"""
map_routes.py — Harita istihbarat operasyonları.

Reverse geocoding, bölge istatistikleri ve tile proxy
endpoint'lerini sağlar.
"""

from __future__ import annotations

import asyncio
import hashlib
import json
import logging
import time
from typing import Any, Dict, List, Optional

import httpx
from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field, ConfigDict
from sqlalchemy import Numeric, case, cast, func, select, text
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import settings
from app.db.session import get_db
from app.models.anomaly import Anomaly
from app.models.enums import AnomalyStatus
from app.utils.redis_client import get_shared_redis

logger = logging.getLogger(__name__)

router = APIRouter()


# ═══════════════════════════════════════════════════════════════════════════
# Schemas
# ═══════════════════════════════════════════════════════════════════════════


class ReverseGeocodeResponse(BaseModel):
    """Reverse geocoding yanıtı."""

    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "lat": 41.0082,
                "lng": 28.9784,
                "display_name": "Fatih, İstanbul, Türkiye",
                "country": "Türkiye",
                "country_code": "tr",
                "city": "İstanbul",
                "state": "İstanbul",
            }
        }
    )

    lat: float = Field(..., description="Sorgu enlemi")
    lng: float = Field(..., description="Sorgu boylamı")
    display_name: Optional[str] = Field(None, description="Tam adres")
    country: Optional[str] = Field(None, description="Ülke adı")
    country_code: Optional[str] = Field(None, description="Ülke kodu (ISO 3166)")
    city: Optional[str] = Field(None, description="Şehir")
    state: Optional[str] = Field(None, description="Bölge/Eyalet")


class GeoSearchResult(BaseModel):
    """Geocoding arama sonucu."""

    display_name: str = Field(..., description="Tam adres")
    lat: float = Field(..., description="Enlem")
    lng: float = Field(..., description="Boylam")
    place_type: Optional[str] = Field(None, description="Yer tipi")
    importance: Optional[float] = Field(None, description="Önem derecesi")


class RegionStatItem(BaseModel):
    """Bölge istatistik satırı."""

    region: str = Field(..., description="Ülke/bölge adı")
    total_count: int = Field(0, description="Toplam anomali sayısı")
    verified_count: int = Field(0, description="Doğrulanmış anomali sayısı")
    avg_confidence: float = Field(0.0, description="Ortalama güven skoru")


class RegionStatsResponse(BaseModel):
    """Bölge bazında istatistik yanıtı."""

    regions: List[RegionStatItem] = Field(default_factory=list)
    total_regions: int = Field(0, description="Toplam bölge sayısı")


# ═══════════════════════════════════════════════════════════════════════════
# Nominatim istemcisi
# ═══════════════════════════════════════════════════════════════════════════

NOMINATIM_BASE = "https://nominatim.openstreetmap.org"
NOMINATIM_CACHE_SECONDS = 7 * 24 * 3600
# Kullanım koşulu: uygulama başına saniyede en çok bir istek (operations.osmfoundation.org).
NOMINATIM_MIN_INTERVAL_MS = 1100
NOMINATIM_MAX_WAIT_S = 5.0


def _geocode_error(status_code: int = status.HTTP_502_BAD_GATEWAY) -> HTTPException:
    busy = status_code == status.HTTP_503_SERVICE_UNAVAILABLE
    return HTTPException(
        status_code=status_code,
        detail=(
            "Yer arama servisi şu an yoğun. Birkaç saniye sonra yeniden deneyin."
            if busy
            else "Yer arama servisi yanıt vermedi. Biraz sonra yeniden deneyin."
        ),
    )


async def _nominatim_slot(redis: Any) -> None:
    """Bütün API süreçleri için ortak saniyede-bir sırası (Redis'te süreli kilit)."""
    deadline = time.monotonic() + NOMINATIM_MAX_WAIT_S
    while not await redis.set("nominatim:slot", "1", px=NOMINATIM_MIN_INTERVAL_MS, nx=True):
        if time.monotonic() >= deadline:
            raise _geocode_error(status.HTTP_503_SERVICE_UNAVAILABLE)
        await asyncio.sleep(0.15)


async def _nominatim(path: str, params: Dict[str, str]) -> Any:
    """Önbellekli, sıraya giren Nominatim isteği; hata metni kullanıcıya sızmaz."""
    digest = hashlib.sha256(json.dumps([path, params], sort_keys=True).encode()).hexdigest()
    key = f"nominatim:{digest}"
    redis = get_shared_redis()
    try:
        cached = await redis.get(key)
        if cached:
            return json.loads(cached)
        await _nominatim_slot(redis)
    except HTTPException:
        raise
    except Exception as exc:
        # Redis yoksa ortak sıra da yoktur; koşulu çiğnememek için istek atılmaz.
        logger.warning("Nominatim sırası alınamadı: %s", exc)
        raise _geocode_error(status.HTTP_503_SERVICE_UNAVAILABLE) from exc

    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.get(
                f"{NOMINATIM_BASE}/{path}",
                params=params,
                headers={"User-Agent": settings.HTTP_USER_AGENT},
            )
            resp.raise_for_status()
            data = resp.json()
    except (httpx.HTTPError, ValueError) as exc:
        logger.warning("Nominatim hatası (%s): %s", path, exc)
        raise _geocode_error() from exc

    try:
        await redis.set(key, json.dumps(data), ex=NOMINATIM_CACHE_SECONDS)
    except Exception as exc:
        logger.warning("Nominatim önbelleği yazılamadı: %s", exc)
    return data


# ═══════════════════════════════════════════════════════════════════════════
# ENDPOINTS
# ═══════════════════════════════════════════════════════════════════════════


@router.get("/", tags=["maps"])
def get_maps():
    """Harita API durumu."""
    return {
        "status": "ok",
        "providers": ["esri", "maptiler", "ign", "osm"],
        "features": ["reverse-geocode", "search", "region-stats"],
    }


@router.get(
    "/reverse-geocode",
    response_model=ReverseGeocodeResponse,
    summary="Reverse geocoding",
    description="Koordinattan adres bilgisi döndürür (Nominatim OSM).",
    tags=["maps"],
)
async def reverse_geocode(
    lat: float = Query(..., description="Enlem", ge=-90.0, le=90.0),
    lng: float = Query(..., description="Boylam", ge=-180.0, le=180.0),
) -> ReverseGeocodeResponse:
    """
    Nominatim API ile koordinattan adres bilgisi alır (yanıt önbelleklenir).
    """
    # ~11 m'ye yuvarlanır: aynı yer için yinelenen istek önbellekten döner.
    data = await _nominatim(
        "reverse",
        {
            "lat": f"{lat:.4f}",
            "lon": f"{lng:.4f}",
            "format": "json",
            "addressdetails": "1",
            "accept-language": "tr",
        },
    )
    if not isinstance(data, dict):
        raise _geocode_error()
    address = data.get("address") or {}
    # Açık denizde Nominatim 200 ile {"error": …} döner: adres yoktur, hata değildir.
    return ReverseGeocodeResponse(
        lat=lat,
        lng=lng,
        display_name=data.get("display_name"),
        country=address.get("country"),
        country_code=address.get("country_code"),
        city=address.get("city") or address.get("town") or address.get("village"),
        state=address.get("state"),
    )


@router.get(
    "/search",
    response_model=List[GeoSearchResult],
    summary="Yer arama (geocoding)",
    description="Metin tabanlı yer arama — Nominatim OSM kullanır.",
    tags=["maps"],
)
async def geo_search(
    q: str = Query(..., description="Arama sorgusu", min_length=2, max_length=200),
    limit: int = Query(5, description="Maksimum sonuç sayısı", ge=1, le=10),
) -> List[GeoSearchResult]:
    """
    Nominatim API ile metin tabanlı yer arama (yanıt önbelleklenir).
    """
    query = " ".join(q.split())
    if len(query) < 2:
        raise HTTPException(status_code=422, detail="Arama en az 2 karakter olmalı.")
    results = await _nominatim(
        "search",
        {
            "q": query,
            "format": "json",
            "limit": str(limit),
            "addressdetails": "0",
            "accept-language": "tr",
        },
    )
    if not isinstance(results, list):
        raise _geocode_error()

    places: List[GeoSearchResult] = []
    for r in results:
        try:
            places.append(
                GeoSearchResult(
                    display_name=r["display_name"],
                    lat=float(r["lat"]),
                    lng=float(r["lon"]),
                    place_type=r.get("type"),
                    importance=float(r["importance"]) if r.get("importance") is not None else None,
                )
            )
        except (KeyError, TypeError, ValueError):
            continue  # koordinatsız sonuç haritada gösterilemez (eskiden 0,0'a düşüyordu)
    return places


@router.get(
    "/region-stats",
    response_model=RegionStatsResponse,
    summary="Bölge bazında istatistikler",
    description="Anomalilerin ülke/bölge bazında dağılım istatistiklerini döndürür.",
    tags=["maps"],
)
async def region_stats(
    db: AsyncSession = Depends(get_db),
) -> RegionStatsResponse:
    """
    meta_data JSONB alanından country/region bilgisini çıkararak
    bölge bazında anomali istatistiklerini hesaplar.
    """
    stmt = select(
        func.coalesce(
            Anomaly.meta_data.op("->>")(  "country"),
            Anomaly.meta_data.op("->>")("region"),
            text("'Unknown'"),
        ).label("region"),
        func.count(Anomaly.id).label("total_count"),
        func.count(
            # Eskiden "beklemede değil" sayılıyordu: reddedilen bulgular da doğrulanmış görünüyordu.
            case((Anomaly.status == AnomalyStatus.VERIFIED.value, 1))
        ).label("verified_count"),
        # Postgres'te round(double precision, integer) yoktur; numeric'e çevrilir.
        func.round(cast(func.avg(Anomaly.confidence_score), Numeric), 1).label("avg_confidence"),
    ).group_by(text("region")).order_by(func.count(Anomaly.id).desc()).limit(100)

    result = await db.execute(stmt)
    rows = result.all()

    regions = [
        RegionStatItem(
            region=row.region,
            total_count=row.total_count,
            verified_count=row.verified_count or 0,
            avg_confidence=float(row.avg_confidence or 0),
        )
        for row in rows
    ]

    return RegionStatsResponse(
        regions=regions,
        total_regions=len(regions),
    )
