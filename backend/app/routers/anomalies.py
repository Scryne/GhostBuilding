"""
anomalies.py — GhostBuilding anomali API endpoint'leri.

Anomali listeleme (mekansal filtreleme), detay görüntüleme,
tarama başlatma, görev durumu sorgulama, tile karşılaştırma
ve istatistik endpoint'lerini sağlar.

Tüm response'lar Pydantic v2 schema'ları kullanır.
OpenAPI dokümantasyonu eksiksiz olarak tanımlanmıştır.
"""

from __future__ import annotations

import asyncio
import base64
import csv
import io
import json
import logging
import math
import uuid
from datetime import datetime, timezone, timedelta
from typing import Any, Dict, Generic, List, Optional, Tuple, TypeVar

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from pydantic import BaseModel, Field, ConfigDict, field_validator
from sqlalchemy import func, text, case, select, and_, or_
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import settings
# Tarama üçüncü taraf karo sunucularına ve projenin MapTiler kotasına istek atar:
# yalnız giriş yapmış kullanıcılar başlatabilir.
from app.services.auth_service import get_current_user
from app.db.meta import merge_meta
from app.db.session import get_db
from app.models.anomaly import Anomaly
from app.models.anomaly_image import AnomalyImage
from app.models.verification import Verification
from app.models.enums import (
    VerificationVote,
)
from app.routers.deps import valid_anomaly_id
from app.services.tile_fetcher import provider_name
from app.tasks.publish import enqueue
from app.utils.redis_client import get_shared_redis

logger = logging.getLogger(__name__)

router = APIRouter()

# ═══════════════════════════════════════════════════════════════════════════
# Pydantic v2 Schemas
# ═══════════════════════════════════════════════════════════════════════════

DataT = TypeVar("DataT")


# ---------------------------------------------------------------------------
# Pagination
# ---------------------------------------------------------------------------


class PaginationMeta(BaseModel):
    """Sayfalama meta bilgisi."""

    model_config = ConfigDict(json_schema_extra={
        "example": {"page": 1, "limit": 20, "total": 142, "total_pages": 8},
    })

    page: int = Field(..., description="Mevcut sayfa numarası", ge=1)
    limit: int = Field(..., description="Sayfa başına kayıt sayısı", ge=1, le=100)
    total: int = Field(..., description="Toplam kayıt sayısı", ge=0)
    total_pages: int = Field(..., description="Toplam sayfa sayısı", ge=0)


class PaginatedResponse(BaseModel, Generic[DataT]):
    """Genel sayfalanmış yanıt wrapper'ı."""

    model_config = ConfigDict(from_attributes=True)

    data: List[DataT] = Field(..., description="Sonuç listesi")
    pagination: PaginationMeta


# ---------------------------------------------------------------------------
# Anomaly — List Item
# ---------------------------------------------------------------------------


class AnomalyListTile(BaseModel):
    """Liste görünümünde yan yana gösterilen kaynak karosu."""

    provider: str = Field(..., description="Görüntü kaynağı", examples=["esri"])
    image_url: str = Field(..., description="Kanıt karosunun adresi")


class AnomalyListItem(BaseModel):
    """GET /anomalies listesinde dönen kısaltılmış anomali özeti."""

    model_config = ConfigDict(
        from_attributes=True,
        json_schema_extra={
            "example": {
                "id": "a1b2c3d4-e5f6-7890-abcd-ef1234567890",
                "lat": 41.0082,
                "lng": 28.9784,
                "category": "GHOST_BUILDING",
                "confidence_score": 87.5,
                "title": "İstanbul — Hayalet yapı tespit edildi",
                "status": "PENDING",
                "detected_at": "2026-04-12T10:30:00Z",
                "thumbnail_url": None,
            }
        },
    )

    id: str = Field(..., description="Anomali UUID")
    lat: float = Field(..., description="Enlem")
    lng: float = Field(..., description="Boylam")
    category: str = Field(..., description="Anomali kategorisi", examples=["GHOST_BUILDING"])
    confidence_score: float = Field(..., description="Güven skoru (0–100)")
    title: Optional[str] = Field(None, description="Kısa başlık")
    status: str = Field(..., description="Doğrulama durumu", examples=["PENDING"])
    detected_at: Optional[datetime] = Field(None, description="Tespit zamanı (UTC)")
    thumbnail_url: Optional[str] = Field(None, description="Küçük resim URL'si")
    tiles: List[AnomalyListTile] = Field(
        default_factory=list,
        description="Aynı konumun bütün kaynaklardaki karoları (kaynak adına göre sıralı)",
    )
    location_label: Optional[str] = Field(
        None, description="Konumun okunur adı (biliniyorsa, ör. referans taramadaki tesis adı)"
    )


# ---------------------------------------------------------------------------
# Anomaly — Image Detail
# ---------------------------------------------------------------------------


class AnomalyImageSchema(BaseModel):
    """Anomali ile ilişkili görüntü bilgisi."""

    model_config = ConfigDict(from_attributes=True)

    id: str = Field(..., description="Görüntü UUID")
    provider: str = Field(..., description="Görüntü kaynağı", examples=["ESRI"])
    image_url: str = Field(..., description="Görüntü erişim URL'si")
    captured_at: Optional[datetime] = Field(
        None, description="Karonun indirildiği zaman; uydunun çekim tarihi kaynaklardan gelmez"
    )
    zoom_level: Optional[int] = Field(None, description="Zoom seviyesi")
    tile_x: Optional[int] = Field(None, description="Tile X koordinatı")
    tile_y: Optional[int] = Field(None, description="Tile Y koordinatı")
    tile_z: Optional[int] = Field(None, description="Tile Z koordinatı")
    diff_score: Optional[float] = Field(None, description="Piksel fark skoru")
    is_blurred: bool = Field(False, description="Bulanıklaştırma tespit edildi mi")


# ---------------------------------------------------------------------------
# Anomaly — Verification Stats
# ---------------------------------------------------------------------------


class VerificationStats(BaseModel):
    """Anomali doğrulama istatistikleri."""

    total_votes: int = Field(0, description="Toplam oy sayısı")
    confirm_count: int = Field(0, description="Onay oyu sayısı")
    deny_count: int = Field(0, description="Red oyu sayısı")
    uncertain_count: int = Field(0, description="Belirsiz oy sayısı")
    confirmation_rate: float = Field(0.0, description="Onay oranı (%)")


# ---------------------------------------------------------------------------
# Anomaly — Time Series Entry
# ---------------------------------------------------------------------------


class TimeSeriesEntry(BaseModel):
    """Tarihsel zaman serisi veri noktası."""

    date: str = Field(..., description="Tarih (YYYY-MM-DD)")
    confidence_score: Optional[float] = Field(None, description="O tarihteki güven skoru")
    provider_count: Optional[int] = Field(None, description="Tile sağlayıcı sayısı")
    event: Optional[str] = Field(None, description="Olay açıklaması")


# ---------------------------------------------------------------------------
# Anomaly — Full Detail
# ---------------------------------------------------------------------------


class AnomalyDetail(BaseModel):
    """GET /anomalies/{id} — Tam anomali detayı."""

    model_config = ConfigDict(
        from_attributes=True,
        json_schema_extra={
            "example": {
                "id": "a1b2c3d4-e5f6-7890-abcd-ef1234567890",
                "lat": 41.0082,
                "lng": 28.9784,
                "category": "GHOST_BUILDING",
                "confidence_score": 87.5,
                "title": "İstanbul — Hayalet yapı tespit edildi",
                "description": "Google Maps uydu görüntüsünde mevcut ancak OSM haritasında bulunmayan yapı.",
                "status": "PENDING",
                "detected_at": "2026-04-12T10:30:00Z",
                "verified_at": None,
                "source_providers": ["esri", "maptiler", "ign"],
                "detection_methods": ["pixel_diff", "geospatial"],
                "meta_data": {"task_id": "abc123"},
                "created_at": "2026-04-12T10:30:00Z",
                "updated_at": "2026-04-12T10:30:00Z",
                "images": [],
                "verification_stats": {
                    "total_votes": 5,
                    "confirm_count": 4,
                    "deny_count": 1,
                    "uncertain_count": 0,
                    "confirmation_rate": 80.0,
                },
                "time_series": [],
            }
        },
    )

    id: str = Field(..., description="Anomali UUID")
    lat: float = Field(..., description="Enlem")
    lng: float = Field(..., description="Boylam")
    category: str = Field(..., description="Anomali kategorisi")
    confidence_score: float = Field(..., description="Güven skoru (0–100)")
    title: Optional[str] = Field(None, description="Kısa başlık")
    description: Optional[str] = Field(None, description="Detaylı açıklama")
    status: str = Field(..., description="Doğrulama durumu")
    detected_at: Optional[datetime] = Field(None, description="Tespit zamanı (UTC)")
    verified_at: Optional[datetime] = Field(None, description="Doğrulama zamanı (UTC)")
    source_providers: Optional[List[str]] = Field(None, description="Kaynak sağlayıcılar")
    detection_methods: Optional[List[str]] = Field(None, description="Tespit yöntemleri")
    meta_data: Optional[Dict[str, Any]] = Field(None, description="Ek metadata")
    location_label: Optional[str] = Field(None, description="Konumun okunur adı (biliniyorsa)")
    created_at: Optional[datetime] = Field(None, description="Kayıt oluşturulma zamanı")
    updated_at: Optional[datetime] = Field(None, description="Son güncelleme zamanı")

    images: List[AnomalyImageSchema] = Field(default_factory=list, description="İlgili görüntüler")
    verification_stats: VerificationStats = Field(
        default_factory=VerificationStats, description="Doğrulama istatistikleri"
    )
    time_series: List[TimeSeriesEntry] = Field(
        default_factory=list, description="Tarihsel zaman serisi özeti"
    )


# ---------------------------------------------------------------------------
# Scan — Request & Response
# ---------------------------------------------------------------------------


class ScanRequest(BaseModel):
    """POST /anomalies/scan — Tarama başlatma isteği."""

    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "lat": 41.0082,
                "lng": 28.9784,
                "zoom": 15,
                "radius_km": 5.0,
            }
        }
    )

    lat: float = Field(..., description="Tarama merkez enlemi", ge=-90.0, le=90.0)
    lng: float = Field(..., description="Tarama merkez boylamı", ge=-180.0, le=180.0)
    zoom: Optional[int] = Field(15, description="Zoom seviyesi (varsayılan 15)", ge=1, le=20)
    radius_km: Optional[float] = Field(
        5.0, description="Tarama yarıçapı (km, 0.1–50)", ge=0.1, le=50.0
    )

    @field_validator("lat")
    @classmethod
    def validate_lat(cls, v: float) -> float:
        """Enlem -90..90 arasında olmalıdır."""
        if not -90.0 <= v <= 90.0:
            raise ValueError("Enlem -90 ile 90 arasında olmalıdır.")
        return round(v, 8)

    @field_validator("lng")
    @classmethod
    def validate_lng(cls, v: float) -> float:
        """Boylam -180..180 arasında olmalıdır."""
        if not -180.0 <= v <= 180.0:
            raise ValueError("Boylam -180 ile 180 arasında olmalıdır.")
        return round(v, 8)


class ScanResponse(BaseModel):
    """POST /anomalies/scan — Tarama başlatma yanıtı."""

    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "task_id": "d4e5f6a7-b8c9-0123-4567-890abcdef123",
                "estimated_seconds": 5,
                "status_url": "/api/v1/anomalies/scan/d4e5f6a7-b8c9-0123-4567-890abcdef123/status",
            }
        }
    )

    task_id: str = Field(..., description="Celery görev ID'si")
    estimated_seconds: int = Field(..., description="Tahmini tamamlanma süresi (saniye)")
    analysis_zoom: int = Field(
        16, description="Karşılaştırmanın yapıldığı zoom; istekteki zoom ne olursa olsun sabittir"
    )
    radius_applied: bool = Field(
        False,
        description=(
            "Yarıçap bu kurulumda taramayı genişletiyor mu. Bina dedektörü kapalıyken tarama, "
            "merkezi içeren tek karoyu karşılaştırır; yarıçap yalnız OSM bina sorgusunda kullanılır."
        ),
    )
    status_url: str = Field(..., description="Görev durumu sorgulama URL'si")


# ---------------------------------------------------------------------------
# Scan — Task Status
# ---------------------------------------------------------------------------


class ScanStatusResponse(BaseModel):
    """GET /anomalies/scan/{task_id}/status — Görev durumu yanıtı."""

    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "task_id": "d4e5f6a7-b8c9-0123-4567-890abcdef123",
                "status": "running",
                "progress_percent": 65,
                "current_step": "Anomali analizi çalıştırılıyor",
                "anomaly_count": None,
                "anomaly_urls": None,
            }
        }
    )

    task_id: str = Field(..., description="Celery görev ID'si")
    status: str = Field(
        ...,
        description="Görev durumu: pending | running | complete | failed",
        examples=["pending"],
    )
    progress_percent: Optional[int] = Field(None, description="İlerleme yüzdesi (0–100)")
    current_step: Optional[str] = Field(None, description="Mevcut adım açıklaması")
    anomaly_count: Optional[int] = Field(
        None, description="Tamamlandıysa: bulunan anomali sayısı"
    )
    anomaly_urls: Optional[List[str]] = Field(
        None, description="Tamamlandıysa: anomali detay URL'leri"
    )


# ---------------------------------------------------------------------------
# Tile Compare
# ---------------------------------------------------------------------------


class TileCompareResponse(BaseModel):
    """GET /anomalies/tiles/compare — Tile karşılaştırma yanıtı."""

    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "lat": 41.0082,
                "lng": 28.9784,
                "zoom": 15,
                "tile_coords": {"x": 19295, "y": 11826, "z": 15},
                "provider_images": {
                    "esri": "data:image/jpeg;base64,/9j/4AAQ...",
                    "maptiler": "data:image/jpeg;base64,/9j/4AAQ...",
                },
                "diff_scores": {"esri_vs_maptiler": 0.23},
                "anomaly_indicators": {
                    "has_significant_diff": False,
                    "max_diff_pair": "esri_vs_maptiler",
                    "max_diff_score": 0.23,
                    "providers_missing": [],
                },
            }
        }
    )

    lat: float = Field(..., description="Sorgu enlemi")
    lng: float = Field(..., description="Sorgu boylamı")
    zoom: int = Field(..., description="Zoom seviyesi")
    tile_coords: Dict[str, int] = Field(..., description="Tile koordinatları {x, y, z}")
    provider_images: Dict[str, str] = Field(
        default_factory=dict,
        description="Sağlayıcı => görüntü URL/path eşleşmesi",
    )
    diff_scores: Dict[str, float] = Field(
        default_factory=dict,
        description="Sağlayıcı çifti => fark skoru (0–1)",
    )
    anomaly_indicators: Dict[str, Any] = Field(
        default_factory=dict,
        description="Anomali göstergeleri (önemli fark var mı, vs.)",
    )


# ---------------------------------------------------------------------------
# Stats
# ---------------------------------------------------------------------------


class CategoryCount(BaseModel):
    """Kategori bazında anomali sayısı."""

    category: str = Field(..., description="Anomali kategorisi")
    count: int = Field(..., description="Anomali sayısı")


class StatusCount(BaseModel):
    """Durum bazında anomali sayısı (PENDING / UNDER_REVIEW / VERIFIED / REJECTED)."""

    status: str = Field(..., description="Anomali durumu")
    count: int = Field(..., description="Anomali sayısı")


class TopAnomaly(BaseModel):
    """En yüksek güven skorlu anomali özeti."""

    id: str
    lat: float
    lng: float
    category: str
    confidence_score: float
    title: Optional[str] = None
    status: str


class RegionDistribution(BaseModel):
    """Ülke/bölge dağılımı."""

    region: str = Field(..., description="Ülke veya bölge adı")
    count: int = Field(..., description="Anomali sayısı")


class StatsResponse(BaseModel):
    """GET /anomalies/stats — İstatistik yanıtı."""

    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "total_count": 1247,
                "by_category": [
                    {"category": "GHOST_BUILDING", "count": 523},
                    {"category": "CENSORED_AREA", "count": 312},
                ],
                "last_30_days_count": 89,
                "top_10": [],
                "region_distribution": [
                    {"region": "Turkey", "count": 210},
                    {"region": "Unknown", "count": 1037},
                ],
            }
        }
    )

    total_count: int = Field(..., description="Toplam anomali sayısı")
    by_category: List[CategoryCount] = Field(
        default_factory=list, description="Kategori bazında dağılım"
    )
    by_status: List[StatusCount] = Field(
        default_factory=list, description="Durum bazında dağılım (doğrulanmış sayısı buradan okunur)"
    )
    last_30_days_count: int = Field(0, description="Son 30 günde eklenen anomali sayısı")
    top_10: List[TopAnomaly] = Field(
        default_factory=list, description="En yüksek güven skorlu 10 anomali"
    )
    region_distribution: List[RegionDistribution] = Field(
        default_factory=list, description="Ülke/bölge dağılımı"
    )
    building_detector_enabled: bool = Field(
        False,
        description=(
            "Bina dedektörü (GHOST_BUILDING / HIDDEN_STRUCTURE kategorileri) bu kurulumda açık mı. "
            "Kapalıyken bu iki kategoride bulgu üretilmez."
        ),
    )


# ═══════════════════════════════════════════════════════════════════════════
# Yardımcı Fonksiyonlar
# ═══════════════════════════════════════════════════════════════════════════


def _split_csv(value: Optional[str]) -> List[str]:
    """ "A,B" → ["A", "B"] (boşlukları ve boş öğeleri atar)."""
    if not value:
        return []
    return [part.strip().upper() for part in value.split(",") if part.strip()]


def _public_meta(meta_data: Optional[Dict[str, Any]]) -> Optional[Dict[str, Any]]:
    """Kullanıcı başına güven puanı farkları iç kayıttır, yanıtta gösterilmez."""
    if not meta_data:
        return meta_data
    return {k: v for k, v in meta_data.items() if k != "trust_deltas"}


def _location_label(meta_data: Optional[Dict[str, Any]]) -> Optional[str]:
    """Kayıttaki okunur konum adı (referans taraması tesis adını yazar)."""
    if not meta_data:
        return None
    value = meta_data.get("reference_site") or meta_data.get("location_label")
    return str(value) if value else None


async def _get_redis_client():
    """Paylaşılan async Redis client'ı döndürür (kapatılmaz)."""
    return get_shared_redis()


SCAN_USER_PREFIX = "ratelimit:scan:user:"
# Dedektörsüz tek karo taraması için bildirilen süre (ölçüm: docs/denetim-2026-12-30.md).
SCAN_ESTIMATE_SECONDS = 5  # ölçüldü (2026-12-31): 0,3–1 sn; pay kuyruk beklemesi içindir


async def _take_scan_slot(user_id: str) -> None:
    """
    Hesap başına saatlik tarama hakkından bir tane kullanır (IP sınırı ara katmandadır).

    Sayaç tek komutla artırılır; eskiden önce okunup sonra artırılıyordu ve aynı anda gelen
    istekler sınırı birlikte geçiyordu. Ayrıca IP ile sayıldığı için aynı vekilin arkasındaki
    herkes tek hakkı paylaşıyordu.

    Raises:
        HTTPException: Hak dolduğunda (429).
    """
    limit = settings.RATE_LIMIT_SCAN_PER_USER_PER_HOUR
    key = f"{SCAN_USER_PREFIX}{user_id}"
    try:
        r = await _get_redis_client()
        pipe = r.pipeline()
        pipe.incr(key)
        pipe.expire(key, 3600, nx=True)
        used = int((await pipe.execute())[0])
        ttl = int(await r.ttl(key)) if used > limit else 0
    except Exception as exc:
        # Redis bağlantı hatası durumunda isteği engelleme — grace mode
        logger.warning("Tarama hakkı kontrolü başarısız (grace): %s", exc)
        return

    if used > limit:
        retry_after = max(ttl, 1)
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail={
                "error": "Rate limit exceeded",
                "message": f"Saatte en fazla {limit} tarama başlatabilirsiniz.",
                "retry_after_seconds": retry_after,
            },
            headers={"Retry-After": str(retry_after)},
        )


async def _return_scan_slot(user_id: str) -> None:
    """Başlatılamayan tarama haktan düşmez."""
    try:
        r = await _get_redis_client()
        await r.decr(f"{SCAN_USER_PREFIX}{user_id}")
    except Exception as exc:
        logger.warning("Tarama hakkı iade edilemedi: %s", exc)


def _parse_bbox(value: Optional[str]) -> Optional[Tuple[float, float, float, float]]:
    """``"batı,güney,doğu,kuzey"`` → sayılar. Batı doğudan büyükse kutu 180. meridyeni aşar."""
    if not value:
        return None
    try:
        west, south, east, north = (float(part) for part in value.split(","))
    except ValueError:
        west = south = east = north = math.nan
    if not (-180 <= west <= 180 and -180 <= east <= 180 and -90 <= south < north <= 90):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="bbox 'batı,güney,doğu,kuzey' biçiminde olmalı (ör. 26.0,36.0,45.0,42.0).",
        )
    return west, south, east, north


def _filters(
    *,
    min_confidence: float,
    category: Optional[str],
    status_filter: Optional[str],
    bbox: Optional[str] = None,
) -> list:
    """Liste ve dışa aktarma aynı süzgeçleri uygular."""
    conditions: list = [Anomaly.confidence_score >= min_confidence]
    # Virgülle ayrılmış liste kabul edilir ("PENDING,VERIFIED").
    if categories := _split_csv(category):
        conditions.append(Anomaly.category.in_(categories))
    if statuses := _split_csv(status_filter):
        conditions.append(Anomaly.status.in_(statuses))
    if box := _parse_bbox(bbox):
        west, south, east, north = box
        conditions.append(Anomaly.lat.between(south, north))
        if west <= east:
            conditions.append(Anomaly.lng.between(west, east))
        else:
            conditions.append(or_(Anomaly.lng >= west, Anomaly.lng <= east))
    return conditions


def _csv_cell(value: Any) -> Any:
    """Hesap tablosu ``= + - @`` ile başlayan metni formül sayıp çalıştırır; başına kesme konur."""
    if isinstance(value, str) and value[:1] in ("=", "+", "-", "@", "\t", "\r"):
        return "'" + value
    return value


# ═══════════════════════════════════════════════════════════════════════════
# ENDPOINT: GET /anomalies — Anomali Listesi
# ═══════════════════════════════════════════════════════════════════════════


@router.get(
    "/",
    response_model=PaginatedResponse[AnomalyListItem],
    summary="Anomali listesi",
    description=(
        "Opsiyonel mekansal filtreleme (lat/lng/radius_km), kategori, güven skoru "
        "ve durum filtresi ile sayfalanmış anomali listesi döndürür. "
        "Mekansal sorgulama PostGIS ST_DWithin fonksiyonu ile yapılır."
    ),
    response_description="Sayfalanmış anomali özet listesi",
    tags=["anomalies"],
)
async def list_anomalies(
    lat: Optional[float] = Query(None, description="Merkez enlemi (mekansal filtre)", ge=-85.0511, le=85.0511),
    lng: Optional[float] = Query(None, description="Merkez boylamı (mekansal filtre)", ge=-180.0, le=180.0),
    radius_km: float = Query(50.0, description="Arama yarıçapı (km)", gt=0, le=500),
    category: Optional[str] = Query(
        None,
        description="Anomali kategorisi filtresi",
        examples=["GHOST_BUILDING", "CENSORED_AREA"],
    ),
    min_confidence: float = Query(40.0, description="Minimum güven skoru (0–100)", ge=0, le=100),
    status_filter: Optional[str] = Query(
        None,
        alias="status",
        description="Durum filtresi",
        examples=["PENDING", "VERIFIED"],
    ),
    sort: str = Query(
        "newest",
        description="Sıralama: newest (en yeni) | confidence (en yüksek puan)",
        pattern="^(newest|confidence)$",
    ),
    bbox: Optional[str] = Query(
        None,
        description="Görünen harita kutusu: batı,güney,doğu,kuzey (batı > doğu ise 180. meridyeni aşar)",
        examples=["26.0,36.0,45.0,42.0"],
    ),
    page: int = Query(1, description="Sayfa numarası", ge=1, le=10_000),
    limit: int = Query(20, description="Sayfa başına kayıt sayısı", ge=1, le=100),
    db: AsyncSession = Depends(get_db),
) -> PaginatedResponse[AnomalyListItem]:
    """
    Anomali listesini döndürür.

    - **Mekansal Filtre**: `lat` ve `lng` parametreleri verildiğinde,
      belirtilen `radius_km` içindeki anomaliler PostGIS `ST_DWithin`
      ile filtrelenir.
    - **Kategori Filtresi**: `category` parametresi ile belirli bir
      anomali türüne daraltılabilir.
    - **Güven Skoru**: `min_confidence` ile minimum skor belirlenir.
    - **Durum Filtresi**: `status` ile PENDING/VERIFIED/REJECTED
      gibi durumlara göre filtrelenir.
    """

    conditions = _filters(
        min_confidence=min_confidence, category=category, status_filter=status_filter, bbox=bbox
    )

    # Mekansal filtre — PostGIS ST_DWithin
    if lat is not None and lng is not None:
        # radius_km → metre cevir; ST_DWithin geography modunda metre kullanır
        radius_m = radius_km * 1000.0
        point_wkt = f"SRID=4326;POINT({lng} {lat})"
        spatial_filter = func.ST_DWithin(
            func.geography(Anomaly.geom),  # ix_anomalies_geography ile birebir aynı ifade
            func.ST_GeographyFromText(point_wkt),
            radius_m,
        )
        conditions.append(spatial_filter)

    # --- Toplam sayı ---
    count_stmt = select(func.count(Anomaly.id)).where(and_(*conditions))
    total_result = await db.execute(count_stmt)
    total = total_result.scalar() or 0

    total_pages = max(1, (total + limit - 1) // limit)

    from sqlalchemy.orm import selectinload

    # --- Veri sorgusu ---
    offset = (page - 1) * limit
    data_stmt = (
        select(Anomaly)
        .options(selectinload(Anomaly.images))
        .where(and_(*conditions))
        # Kimlik eşitliği bozar: aynı tarama birden çok kaydı aynı anla yazar, sırasız kalırsa
        # sayfalar arasında kayıt tekrarlanır ya da hiç görünmez.
        .order_by(
            Anomaly.confidence_score.desc().nullslast()
            if sort == "confidence"
            else Anomaly.detected_at.desc().nullslast(),
            Anomaly.id,
        )
        .offset(offset)
        .limit(limit)
    )

    result = await db.execute(data_stmt)
    rows = result.scalars().all()

    # Thumbnail: ilk ilişkili görüntü URL'si
    items: List[AnomalyListItem] = []
    for row in rows:
        # Sabit bir seçim: bulanık işaretli karo varsa o, yoksa sağlayıcı adına göre ilk. İlişkinin
        # sırası veritabanına kalırsa aynı bulgunun küçük resmi istekten isteğe değişir.
        images = sorted(row.images, key=lambda img: (not img.is_blurred, img.provider))
        thumbnail = images[0].image_url if images else None

        items.append(
            AnomalyListItem(
                id=str(row.id),
                lat=row.lat,
                lng=row.lng,
                category=row.category,
                confidence_score=row.confidence_score,
                title=row.title,
                status=row.status,
                detected_at=row.detected_at,
                thumbnail_url=thumbnail,
                tiles=[
                    AnomalyListTile(provider=img.provider, image_url=img.image_url)
                    for img in sorted(images, key=lambda img: img.provider)
                    if img.image_url
                ],
                location_label=_location_label(row.meta_data),
            )
        )

    return PaginatedResponse[AnomalyListItem](
        data=items,
        pagination=PaginationMeta(
            page=page,
            limit=limit,
            total=total,
            total_pages=total_pages,
        ),
    )


# ═══════════════════════════════════════════════════════════════════════════
# ENDPOINT: GET /anomalies/export — Anomali Export
# ═══════════════════════════════════════════════════════════════════════════


@router.get(
    "/export",
    summary="Anomali verilerini dışa aktar",
    description=(
        "Filtrelenmiş anomali verilerini CSV veya JSON formatında döndürür. "
        "Proje planındaki 'Veri ihracat ve rapor üretme' özelliğini karşılar."
    ),
    response_description="CSV veya JSON formatında anomali listesi",
    tags=["anomalies"],
)
async def export_anomalies(
    format: str = Query("json", description="Export formatı: json veya csv", pattern="^(json|csv)$"),
    category: Optional[str] = Query(None, description="Kategori filtresi"),
    min_confidence: float = Query(0.0, description="Minimum güven skoru", ge=0, le=100),
    status_filter: Optional[str] = Query(None, alias="status", description="Durum filtresi"),
    bbox: Optional[str] = Query(None, description="batı,güney,doğu,kuzey"),
    limit: int = Query(1000, description="Maksimum kayıt sayısı", ge=1, le=10000),
    db: AsyncSession = Depends(get_db),
):
    """
    Anomali verilerini CSV veya JSON formatında dışa aktarır.

    - **JSON**: Direkt response body olarak döndürülür.
    - **CSV**: `Content-Disposition: attachment` ile dosya olarak indirilir.
    """
    from fastapi.responses import StreamingResponse

    conditions = _filters(
        min_confidence=min_confidence, category=category, status_filter=status_filter, bbox=bbox
    )

    stmt = (
        select(Anomaly)
        .where(and_(*conditions))
        .order_by(Anomaly.detected_at.desc().nullslast(), Anomaly.id)
        .limit(limit)
    )
    result = await db.execute(stmt)
    rows = result.scalars().all()

    if format == "csv":
        output = io.StringIO()
        writer = csv.writer(output)
        writer.writerow([
            "id", "lat", "lng", "category", "confidence_score",
            "title", "status", "detected_at", "source_providers",
            "detection_methods",
        ])
        for row in rows:
            writer.writerow([
                str(row.id), row.lat, row.lng, row.category,
                row.confidence_score, _csv_cell(row.title or ""), row.status,
                row.detected_at.isoformat() if row.detected_at else "",
                ",".join(row.source_providers or []),
                ",".join(row.detection_methods or []),
            ])

        # BOM: Excel UTF-8'i ancak böyle tanır, yoksa Türkçe harfler bozulur.
        return StreamingResponse(
            iter(["\ufeff" + output.getvalue()]),
            media_type="text/csv; charset=utf-8",
            headers={
                "Content-Disposition": "attachment; filename=ghostbuilding_anomalies.csv",
            },
        )

    # JSON format (default)
    data = [
        {
            "id": str(row.id),
            "lat": row.lat,
            "lng": row.lng,
            "category": row.category,
            "confidence_score": row.confidence_score,
            "title": row.title,
            "description": row.description,
            "status": row.status,
            "detected_at": row.detected_at.isoformat() if row.detected_at else None,
            "source_providers": row.source_providers,
            "detection_methods": row.detection_methods,
        }
        for row in rows
    ]

    return {"total": len(data), "format": "json", "data": data}


# ═══════════════════════════════════════════════════════════════════════════
# ENDPOINT: GET /anomalies/stats — İstatistikler
# ═══════════════════════════════════════════════════════════════════════════
# NOT: /stats rotası, /{id} rotasından ÖNCE tanımlanmalı (path param çakışması)


@router.get(
    "/stats",
    response_model=StatsResponse,
    summary="Anomali istatistikleri",
    description=(
        "Toplam anomali sayısı (kategori bazında), son 30 günde eklenenler, "
        "en yüksek güven skorlu top-10 anomali ve ülke/bölge dağılımı."
    ),
    response_description="Anomali istatistik özeti",
    tags=["anomalies"],
)
async def get_anomaly_stats(
    db: AsyncSession = Depends(get_db),
) -> StatsResponse:
    """
    Anomali istatistiklerini döndürür.

    Tüm veriler tek bir endpoint'te toplanmıştır:
    - Kategori bazında toplam sayılar
    - Son 30 gündeki eklenmeler
    - En yüksek güven skorlu top-10
    - Ülke/bölge dağılımı (meta_data'dan)
    """

    # --- Toplam sayı ---
    total_result = await db.execute(select(func.count(Anomaly.id)))
    total_count = total_result.scalar() or 0

    # --- Kategori bazında dağılım ---
    category_stmt = (
        select(Anomaly.category, func.count(Anomaly.id).label("count"))
        .group_by(Anomaly.category)
        .order_by(func.count(Anomaly.id).desc())
    )
    category_result = await db.execute(category_stmt)
    by_category = [
        CategoryCount(category=row.category, count=row.count)
        for row in category_result.all()
    ]

    # --- Durum bazında dağılım ---
    status_result = await db.execute(
        select(Anomaly.status, func.count(Anomaly.id).label("count")).group_by(Anomaly.status)
    )
    by_status = [
        StatusCount(status=row.status or "PENDING", count=row.count)
        for row in status_result.all()
    ]

    # --- Son 30 gün ---
    thirty_days_ago = datetime.now(timezone.utc) - timedelta(days=30)
    recent_stmt = select(func.count(Anomaly.id)).where(
        Anomaly.detected_at >= thirty_days_ago
    )
    recent_result = await db.execute(recent_stmt)
    last_30_days_count = recent_result.scalar() or 0

    # --- Top-10 (en yüksek güven skoru) ---
    top_stmt = (
        select(Anomaly)
        .order_by(Anomaly.confidence_score.desc().nullslast(), Anomaly.id)
        .limit(10)
    )
    top_result = await db.execute(top_stmt)
    top_rows = top_result.scalars().all()
    top_10 = [
        TopAnomaly(
            id=str(row.id),
            lat=row.lat,
            lng=row.lng,
            category=row.category,
            confidence_score=row.confidence_score,
            title=row.title,
            status=row.status,
        )
        for row in top_rows
    ]

    from sqlalchemy import cast, String

    region_stmt = (
        select(
            func.coalesce(
                cast(Anomaly.meta_data.op("->>")("country"), String),
                cast(Anomaly.meta_data.op("->>")("region"), String),
                text("'Unknown'"),
            ).label("region"),
            func.count(Anomaly.id).label("count"),
        )
        .group_by(text("region"))
        .order_by(func.count(Anomaly.id).desc())
        .limit(50)
    )
    region_result = await db.execute(region_stmt)
    region_distribution = [
        RegionDistribution(region=row.region, count=row.count)
        for row in region_result.all()
    ]

    return StatsResponse(
        total_count=total_count,
        by_category=by_category,
        by_status=by_status,
        last_30_days_count=last_30_days_count,
        top_10=top_10,
        region_distribution=region_distribution,
        building_detector_enabled=bool(settings.BUILDING_DETECTOR_WEIGHTS),
    )


# ═══════════════════════════════════════════════════════════════════════════
# ENDPOINT: GET /anomalies/tiles/compare — Tile Karşılaştırma
# ═══════════════════════════════════════════════════════════════════════════


@router.get(
    "/tiles/compare",
    response_model=TileCompareResponse,
    summary="Anlık tile karşılaştırması",
    description=(
        "Belirtilen koordinat ve zoom seviyesinde farklı harita sağlayıcılarının "
        "tile görüntülerini anlık olarak indirir, pixel-diff analizi yapar "
        "ve fark skorlarını döndürür."
    ),
    response_description="Sağlayıcı tile görüntüleri, fark skorları ve anomali göstergeleri",
    tags=["anomalies"],
)
async def compare_tiles(
    lat: float = Query(..., description="Enlem", ge=-85.0511, le=85.0511),
    lng: float = Query(..., description="Boylam", ge=-180.0, le=180.0),
    zoom: int = Query(15, description="Zoom seviyesi", ge=1, le=20),
    providers: Optional[List[str]] = Query(
        None,
        description="Karşılaştırılacak sağlayıcılar (varsayılan: tümü)",
        examples=["esri", "maptiler"],
    ),
) -> TileCompareResponse:
    """
    Anlık tile karşılaştırması yapar.

    1. Belirtilen sağlayıcılardan tile'ları indirir.
    2. Her sağlayıcı çifti için pixel-diff skoru hesaplar.
    3. Anomali göstergelerini (önemli fark, eksik sağlayıcı, vb.) döndürür.
    """
    from app.services.tile_fetcher import (
        PROVIDER_ATTRIBUTION,
        TileFetcher,
        TileProvider,
        imagery_providers,
        lat_lng_to_tile,
    )

    x, y, z = lat_lng_to_tile(lat, lng, zoom)

    # Sağlayıcı filtresi
    requested_providers: Optional[List[TileProvider]] = None
    if providers:
        requested_providers = []
        for p_name in providers:
            try:
                requested_providers.append(TileProvider(p_name.lower()))
            except ValueError:
                logger.warning("Bilinmeyen sağlayıcı: %s — atlanıyor", p_name)

    # Tile'ları indir
    provider_images: Dict[str, str] = {}
    tile_data: Dict[str, Any] = {}
    try:
        async with TileFetcher() as fetcher:
            tiles = await fetcher.fetch_all_providers(
                lat, lng, zoom, providers=requested_providers
            )
            for tp, img in tiles.items():
                # Görüntünün kendisi döner: eskiden hiçbir yerde kaydedilmeyen ve hiçbir
                # route'un sunmadığı "/tiles/cache/..." yolları dönüyordu (kırık görsel).
                buffer = io.BytesIO()
                img.convert("RGB").save(buffer, format="JPEG", quality=85)
                encoded = base64.b64encode(buffer.getvalue()).decode("ascii")
                provider_images[tp.value] = f"data:image/jpeg;base64,{encoded}"
                tile_data[tp.value] = img
    except Exception as exc:
        logger.error("Tile karşılaştırma — indirme hatası: %s", exc)
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Uydu karoları indirilemedi. Biraz sonra yeniden deneyin.",
        ) from exc

    # Pixel-diff skorları hesapla
    diff_scores: Dict[str, float] = {}
    anomaly_indicators: Dict[str, Any] = {
        "has_significant_diff": False,
        "max_diff_pair": None,
        "max_diff_score": 0.0,
        "providers_missing": [],
    }

    provider_keys = list(tile_data.keys())

    # Eksik sağlayıcıları kontrol et
    all_providers = [tp.value for tp in (requested_providers or imagery_providers(lat, lng))]
    anomaly_indicators["providers_missing"] = [
        p for p in all_providers if p not in provider_keys
    ]

    # Her sağlayıcı çifti için diff hesapla. Eskiden var olmayan analyzer.analyze()
    # çağrılıyor (her çift sessizce -1) ve 0–100 ölçekli skor 0.3 ile kıyaslanıyordu.
    if len(provider_keys) >= 2:
        from app.services.analyzers.pixel_diff import PixelDiffAnalyzer, diff_baseline

        analyzer = PixelDiffAnalyzer()
        for i in range(len(provider_keys)):
            for j in range(i + 1, len(provider_keys)):
                p1, p2 = provider_keys[i], provider_keys[j]
                pair_key = f"{p1}_vs_{p2}"
                try:
                    score = analyzer.compute_diff(tile_data[p1], tile_data[p2]).diff_score
                except Exception as diff_exc:
                    logger.warning("Diff hesaplama hatası (%s): %s", pair_key, diff_exc)
                    continue
                diff_scores[pair_key] = round(score, 2)
                if score > anomaly_indicators["max_diff_score"]:
                    anomaly_indicators["max_diff_score"] = round(score, 2)
                    anomaly_indicators["max_diff_pair"] = pair_key

        # Eşik, sıradan konumların p99'u (kaynak sayısına göre); ölçüm ANALYSIS_ZOOM'da.
        p99 = diff_baseline(len(provider_keys))[1]
        anomaly_indicators["has_significant_diff"] = (
            zoom == settings.ANALYSIS_ZOOM
            and anomaly_indicators["max_diff_score"] > p99
        )
        anomaly_indicators["baseline_p99"] = p99
        anomaly_indicators["calibrated_zoom"] = settings.ANALYSIS_ZOOM

    # Kaynak atıfları (kullanım koşulu gereği arayüzde gösterilir)
    anomaly_indicators["attribution"] = {
        key: PROVIDER_ATTRIBUTION[TileProvider(key)] for key in provider_keys
    }

    return TileCompareResponse(
        lat=lat,
        lng=lng,
        zoom=zoom,
        tile_coords={"x": x, "y": y, "z": z},
        provider_images=provider_images,
        diff_scores=diff_scores,
        anomaly_indicators=anomaly_indicators,
    )


# ═══════════════════════════════════════════════════════════════════════════
# ENDPOINT: POST /anomalies/scan — Tarama Başlat
# ═══════════════════════════════════════════════════════════════════════════


@router.post(
    "/scan",
    response_model=ScanResponse,
    status_code=status.HTTP_202_ACCEPTED,
    summary="Anomali taraması başlat",
    description=(
        "Belirtilen koordinat ve yarıçapta yeni bir anomali taraması başlatır. "
        "Celery arka plan görevi olarak çalışır. Hesap başına saatte 5, IP başına saatte 10 istek "
        "sınırı uygulanır. Kuyruk erişilemezse 503 döner ve hak iade edilir."
    ),
    response_description="Başlatılan görevin ID'si, tahmini süre ve durum sorgulama URL'si",
    tags=["anomalies"],
)
async def start_scan(
    body: ScanRequest,
    request: Request,
    db: AsyncSession = Depends(get_db),
    current_user: Any = Depends(get_current_user),
) -> ScanResponse:
    """
    Yeni bir anomali taraması başlatır.

    - **Rate Limit**: Hesap başına saatte en fazla 5 istek (IP sınırı ara katmanda).
    - **Celery Task**: `scan_coordinate` görevi arka planda başlatılır.
    - Tahmini süre radius ve zoom'a göre hesaplanır.
    """

    # Yarıçap sınır kontrolü (haktan düşmeden önce)
    radius = body.radius_km or 5.0
    if radius > settings.MAX_SCAN_RADIUS_KM:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Maksimum tarama yarıçapı {settings.MAX_SCAN_RADIUS_KM} km'dir.",
        )

    user_id = str(current_user.id)
    await _take_scan_slot(user_id)

    from app.models.scan_job import ScanJob
    from app.tasks.scan_tasks import scan_coordinate

    # Görev kimliği ile ScanJob kimliği aynıdır: sonuç kaydı Redis'ten silinse de durum
    # veritabanından okunabilir, uydurma kimlik ise 404 alır.
    scan_job_str = str(uuid.uuid4())
    scan_job = ScanJob(
        id=scan_job_str,
        status="PENDING",
        center_lat=body.lat,
        center_lng=body.lng,
        radius_km=radius,
        user_id=current_user.id,
    )
    db.add(scan_job)
    current_user.submitted_count = (current_user.submitted_count or 0) + 1
    await db.commit()

    try:
        await enqueue(
            scan_coordinate,
            task_id=scan_job_str,
            lat=body.lat,
            lng=body.lng,
            zoom=body.zoom or 15,
            radius_km=radius,
            scan_job_id=scan_job_str,
        )
    except Exception as exc:
        logger.error("Tarama kuyruğa atılamadı: %s", exc)
        scan_job.status = "FAILED"
        scan_job.completed_at = datetime.now(timezone.utc)
        current_user.submitted_count = max(0, (current_user.submitted_count or 1) - 1)
        await db.commit()
        await _return_scan_slot(user_id)
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail={
                "error": "scan_queue_unavailable",
                "message": "Tarama kuyruğuna ulaşılamadı. Hakkınızdan düşülmedi, biraz sonra yeniden deneyin.",
            },
        ) from exc

    logger.info(
        "Tarama başlatıldı: task_id=%s lat=%.4f lng=%.4f radius=%.1fkm",
        scan_job_str, body.lat, body.lng, radius,
    )

    detector_on = bool(settings.BUILDING_DETECTOR_WEIGHTS)
    return ScanResponse(
        task_id=scan_job_str,
        # Dedektör kapalıyken tek karo karşılaştırılır; açıkken OSM sorgusu yarıçapla büyür.
        estimated_seconds=int(30 + radius * 8) if detector_on else SCAN_ESTIMATE_SECONDS,
        status_url=f"/api/v1/anomalies/scan/{scan_job_str}/status",
        analysis_zoom=settings.ANALYSIS_ZOOM,
        radius_applied=detector_on,
    )


# ═══════════════════════════════════════════════════════════════════════════
# ENDPOINT: GET /anomalies/scan/{task_id}/status — Tarama Durumu
# ═══════════════════════════════════════════════════════════════════════════


@router.get(
    "/scan/{task_id}/status",
    response_model=ScanStatusResponse,
    summary="Tarama görev durumu",
    description=(
        "Celery görev durumunu ve ilerleme yüzdesini sorgular. "
        "Tamamlandıysa bulunan anomali sayısı ve detay URL'leri döndürülür."
    ),
    response_description="Görev durumu, ilerleme ve sonuçlar",
    tags=["anomalies"],
)
async def get_scan_status(task_id: str, db: AsyncSession = Depends(get_db)) -> ScanStatusResponse:
    """
    Celery görev durumunu sorgular.

    İlerleme verileri Redis'ten okunur (`scan:progress:{task_id}`).
    Celery result backend'den nihai durum kontrol edilir; orada kayıt yoksa ScanJob'a bakılır.

    Dönen durum değerleri:
    - **pending**: Görev henüz başlamadı
    - **running**: Görev çalışıyor
    - **complete**: Görev tamamlandı
    - **failed**: Görev başarısız oldu

    Hiç var olmamış ya da kaydı silinmiş görev 404 döner; eskiden sonsuza dek "pending" görünüyordu.
    """
    from app.tasks.celery_app import celery_app

    not_found = HTTPException(
        status_code=status.HTTP_404_NOT_FOUND,
        detail={"error": "scan_not_found", "message": "Bu tarama bulunamadı ya da kaydı silinmiş."},
    )
    try:
        task_id = str(uuid.UUID(task_id))
    except ValueError as exc:
        raise not_found from exc

    # Durum eşleşmesi
    STATUS_MAP = {
        "PENDING": "pending",
        "RECEIVED": "pending",
        "STARTED": "running",
        "PROGRESS": "running",
        "RETRY": "running",
        "SUCCESS": "complete",
        "FAILURE": "failed",
        "REVOKED": "failed",
    }

    def read_celery() -> Tuple[str, Any]:
        result = celery_app.AsyncResult(task_id)
        return result.state, result.result

    try:
        celery_state, task_result = await asyncio.wait_for(asyncio.to_thread(read_celery), timeout=6)
    except Exception as exc:
        logger.warning("Görev durumu okunamadı (%s): %s", task_id, exc)
        celery_state, task_result = "PENDING", None
    mapped_status = STATUS_MAP.get(celery_state, "pending")

    # Redis ilerleme verisi
    progress_percent: Optional[int] = None
    current_step: Optional[str] = None
    anomaly_count: Optional[int] = None
    anomaly_urls: Optional[List[str]] = None

    try:
        r = await _get_redis_client()
        progress_raw = await r.get(f"scan:progress:{task_id}")
        if progress_raw:
            progress_data = json.loads(progress_raw)
            progress_percent = progress_data.get("percent")
            current_step = progress_data.get("step")

            # Hata durumu kontrolü
            if progress_percent == -1:
                mapped_status = "failed"
                progress_percent = 0

            # Extra verilerden anomali sayısı
            extra = progress_data.get("extra") or {}
            anomaly_count = extra.get("anomaly_count")
    except Exception as exc:
        logger.warning("Redis ilerleme okuma hatası: %s", exc)

    # Celery bilmediği görevi de PENDING sayar: gerçek mi diye ScanJob kaydına bakılır.
    if celery_state == "PENDING" and progress_percent is None:
        from app.models.scan_job import ScanJob

        job = (await db.execute(select(ScanJob).where(ScanJob.id == task_id))).scalar_one_or_none()
        if job is None:
            raise not_found
        mapped_status = {"RUNNING": "running", "COMPLETED": "complete", "FAILED": "failed"}.get(
            job.status, "pending"
        )
        anomaly_count = job.anomaly_count if mapped_status == "complete" else None

    # Tamamlandıysa sonuç verisini kontrol et
    if mapped_status == "complete" and isinstance(task_result, dict):
        anomalies = task_result.get("anomalies", [])
        anomaly_count = len(anomalies)
        # Yalnız veritabanına yazılmış bulgular: kimliksiz aday açılabilir bir adres değildir.
        anomaly_urls = [
            f"/api/v1/anomalies/{a['id']}"
            for a in anomalies
            if isinstance(a, dict) and a.get("id")
        ]

    return ScanStatusResponse(
        task_id=task_id,
        status=mapped_status,
        progress_percent=progress_percent,
        current_step=current_step,
        anomaly_count=anomaly_count,
        anomaly_urls=anomaly_urls if anomaly_urls else None,
    )


# ═══════════════════════════════════════════════════════════════════════════
# ENDPOINT: GET /anomalies/{id} — Anomali Detayı
# ═══════════════════════════════════════════════════════════════════════════


@router.get(
    "/{anomaly_id}",
    response_model=AnomalyDetail,
    summary="Anomali detayı",
    description=(
        "Belirtilen ID'ye sahip anomalinin tam detayını döndürür. "
        "İlgili görüntüler, doğrulama istatistikleri ve tarihsel zaman serisi özeti dahildir."
    ),
    response_description="Tam anomali detayı (görüntüler, doğrulama, zaman serisi)",
    tags=["anomalies"],
)
async def get_anomaly_detail(
    anomaly_id: str = Depends(valid_anomaly_id),
    db: AsyncSession = Depends(get_db),
) -> AnomalyDetail:
    """
    Anomali detayını döndürür.

    Yanıt şunları içerir:
    - Temel anomali bilgileri (konum, kategori, skor, vb.)
    - İlişkili tile/uydu görüntüleri
    - Topluluk doğrulama istatistikleri (onay/red oranları)
    - Tarihsel zaman serisi özeti
    """

    # Anomali kaydını getir
    stmt = select(Anomaly).where(Anomaly.id == anomaly_id)
    result = await db.execute(stmt)
    anomaly = result.scalar_one_or_none()

    if anomaly is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Anomali bulunamadı: {anomaly_id}",
        )

    # İlişkili görüntüler
    img_stmt = (
        select(AnomalyImage)
        .where(AnomalyImage.anomaly_id == anomaly_id)
        .order_by(AnomalyImage.provider, AnomalyImage.id)
    )
    img_result = await db.execute(img_stmt)
    images = img_result.scalars().all()

    image_schemas = [
        AnomalyImageSchema(
            id=str(img.id),
            provider=img.provider,
            image_url=img.image_url,
            captured_at=img.captured_at,
            zoom_level=img.zoom_level,
            tile_x=img.tile_x,
            tile_y=img.tile_y,
            tile_z=img.tile_z,
            diff_score=img.diff_score,
            is_blurred=img.is_blurred or False,
        )
        for img in images
    ]

    # Doğrulama istatistikleri
    verif_stmt = (
        select(
            func.count(Verification.id).label("total"),
            func.count(case((Verification.vote == VerificationVote.CONFIRM.value, 1))).label("confirm"),
            func.count(case((Verification.vote == VerificationVote.DENY.value, 1))).label("deny"),
            func.count(case((Verification.vote == VerificationVote.UNCERTAIN.value, 1))).label("uncertain"),
        )
        .where(Verification.anomaly_id == anomaly_id)
    )
    verif_result = await db.execute(verif_stmt)
    verif_row = verif_result.one()

    total_votes = verif_row.total or 0
    confirm_count = verif_row.confirm or 0
    deny_count = verif_row.deny or 0
    uncertain_count = verif_row.uncertain or 0
    confirmation_rate = round((confirm_count / total_votes) * 100, 1) if total_votes > 0 else 0.0

    verification_stats = VerificationStats(
        total_votes=total_votes,
        confirm_count=confirm_count,
        deny_count=deny_count,
        uncertain_count=uncertain_count,
        confirmation_rate=confirmation_rate,
    )

    # Zaman serisi özeti — görüntü tarihlerinden ve meta_data'dan oluşturulur
    time_series: List[TimeSeriesEntry] = []

    # Tespit anı
    if anomaly.detected_at:
        time_series.append(
            TimeSeriesEntry(
                date=anomaly.detected_at.strftime("%Y-%m-%d"),
                confidence_score=anomaly.confidence_score,
                event="Anomali tespit edildi",
            )
        )

    # Görüntü tarihlerinden veri noktaları
    for img in images:
        if img.captured_at:
            time_series.append(
                TimeSeriesEntry(
                    date=img.captured_at.strftime("%Y-%m-%d"),
                    provider_count=1,
                    event=f"{provider_name(img.provider)} karosu indirildi",
                )
            )

    # Doğrulama tarihi
    if anomaly.verified_at:
        time_series.append(
            TimeSeriesEntry(
                date=anomaly.verified_at.strftime("%Y-%m-%d"),
                confidence_score=anomaly.confidence_score,
                event=f"Durum güncellendi: {anomaly.status}",
            )
        )

    # Kronolojik sırala
    time_series.sort(key=lambda ts: ts.date)

    return AnomalyDetail(
        id=str(anomaly.id),
        lat=anomaly.lat,
        lng=anomaly.lng,
        category=anomaly.category,
        confidence_score=anomaly.confidence_score,
        title=anomaly.title,
        description=anomaly.description,
        status=anomaly.status,
        detected_at=anomaly.detected_at,
        verified_at=anomaly.verified_at,
        source_providers=anomaly.source_providers,
        detection_methods=anomaly.detection_methods,
        meta_data=_public_meta(anomaly.meta_data),
        location_label=_location_label(anomaly.meta_data),
        created_at=anomaly.created_at,
        updated_at=anomaly.updated_at,
        images=image_schemas,
        verification_stats=verification_stats,
        time_series=time_series,
    )


# ---------------------------------------------------------------------------
# GET /anomalies/{id}/history — Esri Wayback zaman serisi (kanıt, puan değil)
# ---------------------------------------------------------------------------

HISTORY_PENDING_TTL = timedelta(minutes=15)
HISTORY_FAILED_RETRY = timedelta(hours=1)


class HistorySnapshot(BaseModel):
    date: str
    year: int
    image_url: str


class HistoryChange(BaseModel):
    date: str
    date_before: str
    change_type: str
    label: str
    diff_score: float
    ssim: float


class AnomalyHistory(BaseModel):
    """Bulgunun konumunun yıllar içindeki görüntüleri; tarama sonrası arka planda üretilir."""

    status: str = Field(description="ready | empty | pending | failed")
    source: Optional[str] = None
    zoom: Optional[int] = None
    generated_at: Optional[str] = None
    snapshots: List[HistorySnapshot] = Field(default_factory=list)
    changes: List[HistoryChange] = Field(default_factory=list)


def _history_due(history: Optional[Dict[str, Any]], now: datetime) -> bool:
    """Zaman serisi yeniden kuyruğa atılmalı mı (hiç yok, takılmış ya da başarısız)."""
    if not history:
        return True
    status_ = history.get("status")
    stamp = history.get("queued_at") or history.get("generated_at")
    try:
        at = datetime.fromisoformat(stamp) if stamp else None
    except ValueError:
        at = None
    if status_ == "pending":
        return at is None or now - at > HISTORY_PENDING_TTL
    if status_ == "failed":
        return at is None or now - at > HISTORY_FAILED_RETRY
    return False


@router.get(
    "/{anomaly_id}/history",
    response_model=AnomalyHistory,
    summary="Bulgunun tarihsel görüntüleri",
    description=(
        "Konumun Esri World Imagery Wayback sürümlerinden, görüntünün değiştiği tarihler ve kareler. "
        "Puana katılmaz: sıradan şehirler de sık değişir (docs/calibration-history-z16.json). "
        "Henüz üretilmemişse bir kez kuyruğa atılır ve `pending` döner."
    ),
    tags=["anomalies"],
)
async def get_anomaly_history(
    anomaly_id: str = Depends(valid_anomaly_id),
    db: AsyncSession = Depends(get_db),
) -> AnomalyHistory:
    anomaly = (await db.execute(select(Anomaly).where(Anomaly.id == anomaly_id))).scalar_one_or_none()
    if anomaly is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Anomali bulunamadı: {anomaly_id}")

    meta = dict(anomaly.meta_data or {})
    history = meta.get("history")
    now = datetime.now(timezone.utc)

    if _history_due(history, now):
        try:
            from app.tasks.scan_tasks import build_anomaly_history

            await enqueue(build_anomaly_history, str(anomaly.id))
        except Exception as exc:  # kuyruk erişilemezse sonraki istek yeniden dener
            logger.warning("Zaman serisi kuyruğa atılamadı (%s): %s", anomaly_id, exc)
            return AnomalyHistory(status="pending")
        history = {"status": "pending", "queued_at": now.isoformat()}
        await merge_meta(db, anomaly_id, {"history": history})

    return AnomalyHistory(**{k: v for k, v in history.items() if k in AnomalyHistory.model_fields})


class MlFootprintRule(BaseModel):
    osm_min: int
    ml_share_max: float


class MlFootprintBaseline(BaseModel):
    false_alarms: int
    baseline_n: int
    reference_hits: int
    reference_n: int


class AnomalyMlFootprints(BaseModel):
    """Karodaki Microsoft ML bina izi ↔ OSM bina sayısı; kanıttır, puana katılmaz."""

    status: str = Field(description="ready | no_coverage | pending | failed | disabled")
    source: Optional[str] = None
    zoom: Optional[int] = None
    quadkey: Optional[str] = None
    generated_at: Optional[str] = None
    osm: Optional[int] = None
    ml: Optional[int] = None
    ml_share: Optional[float] = None
    flag: bool = False
    rule: Optional[MlFootprintRule] = None
    baseline: Optional[MlFootprintBaseline] = None


@router.get(
    "/{anomaly_id}/ml-footprints",
    response_model=AnomalyMlFootprints,
    summary="Microsoft ML bina izleri kanıtı",
    description=(
        "Bulgunun karosunda OSM bina sayısı ve Microsoft Global ML Building Footprints izi. OSM'de "
        "en az 4 bina olup ML payı %2'nin altındaysa `flag`: Bing görüntüsünde de binalar görünmüyor "
        "olabilir (bağımsız sağlayıcı). Puana katılmaz (docs/spike-bina-izleri.md, Deneme 2). Henüz "
        "üretilmemişse bir kez kuyruğa atılır ve `pending` döner."
    ),
    tags=["anomalies"],
)
async def get_anomaly_ml_footprints(
    anomaly_id: str = Depends(valid_anomaly_id),
    db: AsyncSession = Depends(get_db),
) -> AnomalyMlFootprints:
    anomaly = (await db.execute(select(Anomaly).where(Anomaly.id == anomaly_id))).scalar_one_or_none()
    if anomaly is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Anomali bulunamadı: {anomaly_id}")
    if not settings.ENABLE_ML_FOOTPRINTS:
        return AnomalyMlFootprints(status="disabled")

    meta = dict(anomaly.meta_data or {})
    evidence = meta.get("ml_footprints")
    now = datetime.now(timezone.utc)

    if _history_due(evidence, now):  # aynı yeniden deneme kuralı: yok / takılmış / başarısız
        try:
            from app.tasks.scan_tasks import build_anomaly_ml_footprints

            await enqueue(build_anomaly_ml_footprints, str(anomaly.id))
        except Exception as exc:
            logger.warning("ML izi kanıtı kuyruğa atılamadı (%s): %s", anomaly_id, exc)
            return AnomalyMlFootprints(status="pending")
        evidence = {"status": "pending", "queued_at": now.isoformat()}
        await merge_meta(db, anomaly_id, {"ml_footprints": evidence})

    return AnomalyMlFootprints(**{k: v for k, v in evidence.items() if k in AnomalyMlFootprints.model_fields})
