"""
verifications.py — Topluluk doğrulama endpoint'leri.

Anomali doğrulama oylaması, güven skoru güncelleme,
otomatik durum değişimi ve kullanıcı trust_score
yönetimi mantığını içerir.

Güven Skoru Formülü:
    confirm_ratio = weighted_confirms / (weighted_confirms + weighted_denies)
    community_score:
        10+ oy → confirm_ratio × 15  (max 15 puan)
        3-9 oy → confirm_ratio × 8
        < 3 oy → 0
    final_confidence = base_score + community_score

Otomatik Durum Değişimi:
    10+ oy AND confirm_ratio > 0.75 → VERIFIED
    5+ oy AND confirm_ratio < 0.25 → REJECTED

Trusted Verifier:
    trust_score > 55 → oy 2× ağırlıklı (başlangıç 50)
    Doğru tahmin → trust_score + 0.5
"""

from __future__ import annotations

import logging
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field, ConfigDict, field_validator
from sqlalchemy import and_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.meta import lock_anomaly
from app.db.session import get_db
from app.models.anomaly import Anomaly
from app.models.user import User
from app.models.verification import Verification
from app.models.enums import AnomalyStatus, VerificationVote
from app.routers.deps import valid_anomaly_id
from app.services.auth_service import get_current_user
from app.services.community import (
    NORMAL_VOTE_WEIGHT,
    TRUSTED_VERIFIER_THRESHOLD,
    TRUSTED_VOTE_WEIGHT,
    compute_weighted_votes as _compute_weighted_votes,
    base_confidence as stored_base_confidence,
    community_score as _compute_community_score,
    final_confidence as combine_confidence,
    trust_or_default,
)
from app.utils.sanitizer import validate_safe_string

logger = logging.getLogger(__name__)

router = APIRouter()

# ═══════════════════════════════════════════════════════════════════════════
# Sabitler
# ═══════════════════════════════════════════════════════════════════════════

# trust_score 0–100 ölçeğinde, 50'den başlar, doğru tahminde +0.5. Eskiden eşik 4.0'dı
# (0–5 ölçeği); her kullanıcı ilk oyundan itibaren "güvenilir" sayılıp 2× ağırlık alıyordu.

AUTO_VERIFY_MIN_VOTES = 10           # Otomatik VERIFIED için min oy
AUTO_VERIFY_CONFIRM_RATIO = 0.75     # Otomatik VERIFIED için min onay oranı

AUTO_REJECT_MIN_VOTES = 5            # Otomatik REJECTED için min oy
AUTO_REJECT_CONFIRM_RATIO = 0.25     # Otomatik REJECTED için max onay oranı

CORRECT_PREDICTION_REWARD = 0.5      # Doğru tahmin trust ödülü
WRONG_PREDICTION_PENALTY = 0.1       # Yanlış tahmin trust cezası (yumuşak)

# ═══════════════════════════════════════════════════════════════════════════
# Pydantic v2 Schemas
# ═══════════════════════════════════════════════════════════════════════════


class VerifyRequest(BaseModel):
    """POST /anomalies/{id}/verify — Doğrulama oyu isteği."""

    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "vote": "CONFIRM",
                "comment": "Google uydu görüntüsünde yapı net görünüyor, OSM'de yok.",
            }
        }
    )

    vote: VerificationVote = Field(
        ...,
        description="Oy tipi: CONFIRM, DENY veya UNCERTAIN",
    )
    comment: Optional[str] = Field(
        None,
        description="Opsiyonel yorum (max 2000 karakter)",
        max_length=2000,
    )

    @field_validator("comment")
    @classmethod
    def sanitize_comment(cls, v: Optional[str]) -> Optional[str]:
        """Yorumu doğrular; düz metin olarak saklanır (ekranda kaçırma ön yüzün işi)."""
        return validate_safe_string(v, "Yorum") or None


class VerifyResponse(BaseModel):
    """POST /anomalies/{id}/verify — Doğrulama oyu yanıtı."""

    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "verification_id": "a1b2c3d4-e5f6-7890-abcd-ef1234567890",
                "vote": "CONFIRM",
                "is_update": False,
                "anomaly_status": "PENDING",
                "new_confidence_score": 78.5,
                "message": "Oyunuz kaydedildi.",
            }
        }
    )

    verification_id: str = Field(..., description="Doğrulama kaydı UUID")
    vote: str = Field(..., description="Kaydedilen oy")
    is_update: bool = Field(..., description="Mevcut oy güncellendi mi")
    anomaly_status: str = Field(..., description="Anomali güncel durumu")
    new_confidence_score: float = Field(..., description="Güncellenmiş güven skoru")
    message: str = Field(..., description="Bilgi mesajı")


class VerificationItem(BaseModel):
    """Tek bir doğrulama kaydı özetli görünümü."""

    model_config = ConfigDict(from_attributes=True)

    id: str = Field(..., description="Doğrulama UUID")
    user_id: str = Field(..., description="Kullanıcı UUID")
    username: str = Field(..., description="Kullanıcı adı")
    vote: str = Field(..., description="Oy: CONFIRM / DENY / UNCERTAIN")
    comment: Optional[str] = Field(None, description="Yorum")
    is_trusted_verifier: bool = Field(
        False, description="Güvenilir doğrulayıcı (trust_score > 55)"
    )
    vote_weight: float = Field(1.0, description="Oy ağırlığı")
    created_at: Optional[datetime] = Field(None, description="Oy tarihi")


class VerificationSummary(BaseModel):
    """GET /anomalies/{id}/verifications — Doğrulama özeti."""

    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "anomaly_id": "a1b2c3d4-e5f6-7890-abcd-ef1234567890",
                "total_votes": 15,
                "confirm_count": 11,
                "deny_count": 3,
                "uncertain_count": 1,
                "weighted_confirm_count": 15.0,
                "weighted_deny_count": 3.0,
                "confirm_ratio": 0.833,
                "community_score": 12.5,
                "base_confidence": 72.0,
                "final_confidence": 84.5,
                "anomaly_status": "VERIFIED",
                "verifications": [],
            }
        }
    )

    anomaly_id: str = Field(..., description="Anomali UUID")
    total_votes: int = Field(0, description="Toplam oy sayısı")
    confirm_count: int = Field(0, description="Onay oyu sayısı (ağırlıksız)")
    deny_count: int = Field(0, description="Red oyu sayısı (ağırlıksız)")
    uncertain_count: int = Field(0, description="Belirsiz oy sayısı")
    weighted_confirm_count: float = Field(
        0.0, description="Ağırlıklı onay sayısı (trusted 2×)"
    )
    weighted_deny_count: float = Field(
        0.0, description="Ağırlıklı red sayısı (trusted 2×)"
    )
    confirm_ratio: float = Field(
        0.0, description="Onay oranı (0.0–1.0, ağırlıklı)"
    )
    community_score: float = Field(
        0.0, description="Topluluk katkısı (0–15 puan)"
    )
    base_confidence: float = Field(
        0.0, description="Anomalinin temel güven skoru"
    )
    final_confidence: float = Field(
        0.0, description="Nihai güven skoru (base + community)"
    )
    anomaly_status: str = Field(..., description="Anomali güncel durumu")
    verifications: List[VerificationItem] = Field(
        default_factory=list, description="Son doğrulama kayıtları"
    )


# ═══════════════════════════════════════════════════════════════════════════
# İç Mantık — Ağırlıklı Skor Hesaplama
# ═══════════════════════════════════════════════════════════════════════════


async def _update_anomaly_score_and_status(
    anomaly: Anomaly,
    vote_stats: Dict[str, Any],
    db: AsyncSession,
) -> None:
    """
    Anomali güven skorunu ve durumunu oy istatistiklerine göre günceller.

    Adımlar:
    1. community_score hesapla
    2. final_confidence = base + community
    3. Otomatik durum değişimi kontrol et
    4. Durum değişiminde kullanıcı trust_score güncelle

    Args:
        anomaly: SQLAlchemy Anomaly nesnesi.
        vote_stats: _compute_weighted_votes çıktısı.
        db: Async veritabanı oturumu.
    """
    total_effective = vote_stats["total_effective"]
    confirm_ratio = vote_stats["confirm_ratio"]

    # --- Community score hesapla ---
    community_score = _compute_community_score(total_effective, confirm_ratio)

    # --- Taban + katkı ---
    base_score = stored_base_confidence(anomaly.meta_data, anomaly.confidence_score)
    final_confidence = combine_confidence(base_score, community_score)
    anomaly.confidence_score = final_confidence

    # JSON alanı yeni sözlükle atanır: yerinde değiştirmeyi SQLAlchemy görmez, hiç kaydedilmezdi.
    meta = {
        **(anomaly.meta_data or {}),
        "base_confidence": base_score,
        "community_score": community_score,
        "confirm_ratio": confirm_ratio,
        "total_votes": vote_stats["total_votes"],
    }

    # --- Otomatik durum değişimi ---
    old_status = anomaly.status
    new_status = old_status

    if (
        total_effective >= AUTO_VERIFY_MIN_VOTES
        and confirm_ratio > AUTO_VERIFY_CONFIRM_RATIO
    ):
        new_status = AnomalyStatus.VERIFIED.value
    elif (
        total_effective >= AUTO_REJECT_MIN_VOTES
        and confirm_ratio < AUTO_REJECT_CONFIRM_RATIO
    ):
        new_status = AnomalyStatus.REJECTED.value

    # Durum değiştiyse
    if new_status != old_status:
        anomaly.status = new_status
        anomaly.verified_at = datetime.now(timezone.utc)

        logger.info(
            "Anomali durumu değişti: id=%s %s → %s "
            "(votes=%d, ratio=%.2f, score=%.1f)",
            anomaly.id,
            old_status,
            new_status,
            total_effective,
            confirm_ratio,
            final_confidence,
        )

        # --- Kullanıcı trust_score güncelleme ---
        meta["trust_deltas"] = await _update_voter_trust_scores(
            anomaly_id=str(anomaly.id),
            final_status=new_status,
            db=db,
            previous=meta.get("trust_deltas") or {},
        )

    anomaly.meta_data = meta


async def _update_voter_trust_scores(
    anomaly_id: str,
    final_status: str,
    db: AsyncSession,
    previous: Dict[str, float],
) -> Dict[str, float]:
    """
    Durum kesinleştikten sonra oy verenlerin trust_score'unu günceller.

    - VERIFIED olursa: CONFIRM verenler +0.5, DENY verenler -0.1
    - REJECTED olursa: DENY verenler +0.5, CONFIRM verenler -0.1
    - UNCERTAIN oylar etkilenmez

    Bir bulgu kullanıcıya en çok bir kez puan yazar: karar sonradan tersine dönerse önceki
    kararın yazdığı puan geri alınır. Eskiden durum gidip geldikçe ödül her seferinde yeniden
    ekleniyordu; birkaç hesap aynı bulguyu çevirerek güven puanı biriktirebiliyordu.

    Args:
        previous: Bu bulgunun önceki kararında yazılan puanlar (kullanıcı → fark).

    Returns:
        Bu kararın yazdığı puanlar; ``meta_data["trust_deltas"]`` içinde saklanır.
    """
    right_vote = (
        VerificationVote.CONFIRM.value
        if final_status == AnomalyStatus.VERIFIED.value
        else VerificationVote.DENY.value
    )
    votes = (
        await db.execute(
            select(Verification.user_id, Verification.vote).where(
                Verification.anomaly_id == anomaly_id,
                Verification.vote != VerificationVote.UNCERTAIN.value,
            )
        )
    ).all()
    earned = {
        str(user_id): CORRECT_PREDICTION_REWARD if vote == right_vote else -WRONG_PREDICTION_PENALTY
        for user_id, vote in votes
    }

    affected = sorted(set(earned) | set(previous))
    if not affected:
        return {}
    users = (
        (await db.execute(select(User).where(User.id.in_(affected)).order_by(User.id).with_for_update().execution_options(populate_existing=True)))
        .scalars()
        .all()
    )
    applied: Dict[str, float] = {}
    for user in users:
        key = str(user.id)
        before = trust_or_default(user.trust_score) - float(previous.get(key, 0.0))
        after = min(100.0, max(0.0, before + earned.get(key, 0.0)))
        user.trust_score = round(after, 2)
        if key in earned:
            # Sınıra takılan kısım yazılmaz ki geri alma tam olsun.
            applied[key] = round(after - before, 2)

    logger.info(
        "Güven puanları güncellendi: %d kullanıcı, anomaly=%s status=%s", len(users), anomaly_id, final_status
    )
    return applied


# ═══════════════════════════════════════════════════════════════════════════
# ENDPOINT: POST /anomalies/{anomaly_id}/verify — Oy Ver
# ═══════════════════════════════════════════════════════════════════════════


@router.post(
    "/{anomaly_id}/verify",
    response_model=VerifyResponse,
    summary="Anomali doğrulama oyu ver",
    description=(
        "Belirtilen anomali için CONFIRM, DENY veya UNCERTAIN oyu verir. "
        "Her kullanıcı bir anomali için tek oy verebilir; mevcut oy değiştirilebilir. "
        "Oy sonrası güven skoru otomatik güncellenir. Eşik aşıldığında anomali "
        "durumu otomatik olarak VERIFIED veya REJECTED olarak değişir. "
        "Güvenilir doğrulayıcı (trust_score > 55) oyları 2× ağırlıkla sayılır."
    ),
    response_description="Kaydedilen oy bilgisi ve güncellenmiş anomali durumu",
    tags=["verifications"],
)
async def verify_anomaly(
    body: VerifyRequest,
    anomaly_id: str = Depends(valid_anomaly_id),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> VerifyResponse:
    """
    Anomali doğrulama oyu verir veya mevcut oyu günceller.

    İş akışı:
    1. Anomali varlığını kontrol et
    2. Mevcut oy var mı kontrol et (güncelleme veya yeni)
    3. Oyu kaydet / güncelle
    4. Ağırlıklı oy istatistiklerini hesapla
    5. Anomali güven skorunu ve durumunu güncelle
    6. Gerekirse kullanıcı trust_score'larını güncelle
    """

    # --- Anomali varlık kontrolü ---
    # Satır kilidi aynı bulguya gelen oyları sıraya sokar: çift tıklama iki kayıt, eşzamanlı oylar
    # birbirinin puanını ezen iki hesap üretemez.
    anomaly = await lock_anomaly(db, anomaly_id)

    if anomaly is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={
                "error": "anomaly_not_found",
                "message": f"Anomali bulunamadı: {anomaly_id}",
            },
        )

    # --- Mevcut oy kontrolü ---
    existing_stmt = select(Verification).where(
        and_(
            Verification.anomaly_id == anomaly_id,
            Verification.user_id == current_user.id,
        )
    )
    existing_result = await db.execute(existing_stmt)
    existing_vote = existing_result.scalar_one_or_none()

    is_update = False

    if existing_vote is not None:
        # Mevcut oyu güncelle
        old_vote = existing_vote.vote
        existing_vote.vote = body.vote.value
        existing_vote.comment = body.comment
        existing_vote.created_at = datetime.now(timezone.utc)
        is_update = True

        logger.info(
            "Oy güncellendi: user=%s anomaly=%s %s → %s",
            current_user.id,
            anomaly_id,
            old_vote,
            body.vote.value,
        )
        verification_id = str(existing_vote.id)
    else:
        # Yeni oy oluştur
        new_vote = Verification(
            anomaly_id=anomaly_id,
            user_id=current_user.id,
            vote=body.vote.value,
            comment=body.comment,
        )
        db.add(new_vote)
        await db.flush()  # ID'yi almak için flush

        logger.info(
            "Yeni oy kaydedildi: user=%s anomaly=%s vote=%s",
            current_user.id,
            anomaly_id,
            body.vote.value,
        )
        verification_id = str(new_vote.id)
        current_user.verified_count = (current_user.verified_count or 0) + 1

    # Oturum autoflush'suz: yazılmazsa istatistik sorgusu değiştirilen oyun eski halini sayar.
    await db.flush()

    # --- Ağırlıklı oy istatistiklerini hesapla ---
    vote_stats = await _compute_weighted_votes(anomaly_id, db)

    # --- Anomali skor ve durum güncelle ---
    await _update_anomaly_score_and_status(anomaly, vote_stats, db)

    # --- Değişiklikleri kaydet ---
    await db.commit()
    await db.refresh(anomaly)

    message = (
        "Oyunuz güncellendi." if is_update else "Oyunuz kaydedildi."
    )

    return VerifyResponse(
        verification_id=verification_id,
        vote=body.vote.value,
        is_update=is_update,
        anomaly_status=anomaly.status,
        new_confidence_score=anomaly.confidence_score,
        message=message,
    )


# ═══════════════════════════════════════════════════════════════════════════
# ENDPOINT: GET /anomalies/{anomaly_id}/verifications — Oy Özeti
# ═══════════════════════════════════════════════════════════════════════════


@router.get(
    "/{anomaly_id}/verifications",
    response_model=VerificationSummary,
    summary="Anomali doğrulama özeti",
    description=(
        "Anomali için toplam oy istatistikleri (ağırlıklı ve ağırlıksız), "
        "güven skoru katkısı ve son doğrulama kayıtlarını döndürür. "
        "Kullanıcı bilgileri ve trusted verifier badge'i dahildir."
    ),
    response_description="Oy istatistikleri ve doğrulama kayıt listesi",
    tags=["verifications"],
)
async def get_verifications(
    anomaly_id: str = Depends(valid_anomaly_id),
    page: int = Query(1, description="Sayfa numarası", ge=1, le=10_000),
    limit: int = Query(50, description="Sayfa başına kayıt", ge=1, le=100),
    db: AsyncSession = Depends(get_db),
) -> VerificationSummary:
    """
    Anomali doğrulama özetini döndürür.

    İçerik:
    - Toplam oy sayıları (ağırlıklı/ağırlıksız)
    - Confirm ratio ve community score
    - Base ve final güven skoru
    - Sayfalanmış doğrulama kayıtları (kullanıcı adı, yorum, badge)
    """

    # --- Anomali varlık kontrolü ---
    anomaly_stmt = select(Anomaly).where(Anomaly.id == anomaly_id)
    anomaly_result = await db.execute(anomaly_stmt)
    anomaly = anomaly_result.scalar_one_or_none()

    if anomaly is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={
                "error": "anomaly_not_found",
                "message": f"Anomali bulunamadı: {anomaly_id}",
            },
        )

    # --- Ağırlıklı oy istatistikleri ---
    vote_stats = await _compute_weighted_votes(anomaly_id, db)

    # --- Community score ---
    community_score = _compute_community_score(
        vote_stats["total_effective"],
        vote_stats["confirm_ratio"],
    )

    # --- Base confidence ---
    base_confidence = stored_base_confidence(anomaly.meta_data, anomaly.confidence_score)
    final_confidence = combine_confidence(base_confidence, community_score)

    # --- Doğrulama kayıtları (sayfalanmış, en yeni önce) ---
    offset = (page - 1) * limit
    verif_stmt = (
        select(Verification, User.username, User.trust_score)
        .join(User, Verification.user_id == User.id)
        .where(Verification.anomaly_id == anomaly_id)
        .order_by(Verification.created_at.desc().nullslast())
        .offset(offset)
        .limit(limit)
    )
    verif_result = await db.execute(verif_stmt)
    verif_rows = verif_result.all()

    verification_items: List[VerificationItem] = []
    for row in verif_rows:
        verif = row[0]       # Verification ORM nesnesi
        username = row[1]    # User.username
        trust = trust_or_default(row[2])  # User.trust_score

        is_trusted = trust > TRUSTED_VERIFIER_THRESHOLD
        weight = TRUSTED_VOTE_WEIGHT if is_trusted else NORMAL_VOTE_WEIGHT

        verification_items.append(
            VerificationItem(
                id=str(verif.id),
                user_id=str(verif.user_id),
                username=username,
                vote=verif.vote,
                comment=verif.comment,
                is_trusted_verifier=is_trusted,
                vote_weight=weight,
                created_at=verif.created_at,
            )
        )

    return VerificationSummary(
        anomaly_id=str(anomaly_id),
        total_votes=vote_stats["total_votes"],
        confirm_count=vote_stats["confirm_count"],
        deny_count=vote_stats["deny_count"],
        uncertain_count=vote_stats["uncertain_count"],
        weighted_confirm_count=vote_stats["weighted_confirms"],
        weighted_deny_count=vote_stats["weighted_denies"],
        confirm_ratio=vote_stats["confirm_ratio"],
        community_score=community_score,
        base_confidence=base_confidence,
        final_confidence=final_confidence,
        anomaly_status=anomaly.status,
        verifications=verification_items,
    )
