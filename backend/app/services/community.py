"""
community.py — Topluluk oyunun puana katkısı (tek tanım).

Oy ucu, motorun yeniden taraması ve bakım görevi aynı kuralı kullanır. Bulgunun puanı her zaman
``taban (motorun son ölçümü) + topluluk katkısı`` olarak, en çok 100 ile hesaplanır; taban
``meta_data["base_confidence"]`` içinde durur. Eskiden taban çoğu kayıtta yazılmıyordu ve her yeni
oy, önceki katkının üstüne bir kez daha ekleniyordu.
"""

from __future__ import annotations

from typing import Any, Dict, Optional

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.enums import VerificationVote

COMMUNITY_SCORE_HIGH_VOTES = 15.0    # 10+ oy: en çok katkı
COMMUNITY_SCORE_MED_VOTES = 8.0      # 3-9 oy: en çok katkı
COMMUNITY_SCORE_HIGH_THRESHOLD = 10
COMMUNITY_SCORE_MED_THRESHOLD = 3

DEFAULT_TRUST_SCORE = 50.0
TRUSTED_VERIFIER_THRESHOLD = 55.0    # başlangıçtan en az 10 net doğru tahmin → 2× ağırlık
TRUSTED_VOTE_WEIGHT = 2.0            # güvenilir doğrulayıcının oy çarpanı
NORMAL_VOTE_WEIGHT = 1.0


def trust_or_default(value: Optional[float]) -> float:
    """Kayıtlı 0 puan gerçektir; yalnız boş alan başlangıç puanına düşer (``or 50`` sıfırı da 50 yapıyordu)."""
    return DEFAULT_TRUST_SCORE if value is None else float(value)


def community_score(total_effective: int, confirm_ratio: float) -> float:
    """
    Topluluk katkısı (0–15 puan).

        10+ oy → onay oranı × 15
        3–9 oy → onay oranı × 8
        < 3 oy → 0
    """
    if total_effective >= COMMUNITY_SCORE_HIGH_THRESHOLD:
        return round(confirm_ratio * COMMUNITY_SCORE_HIGH_VOTES, 2)
    if total_effective >= COMMUNITY_SCORE_MED_THRESHOLD:
        return round(confirm_ratio * COMMUNITY_SCORE_MED_VOTES, 2)
    return 0.0


def base_confidence(meta_data: Optional[Dict[str, Any]], current_score: Optional[float]) -> float:
    """Motorun kendi puanı. Taban yazılmamış eski kayıtta, varsa kayıtlı katkı çıkarılarak bulunur."""
    meta = meta_data or {}
    base = meta.get("base_confidence")
    if base is not None:
        return float(base)
    return max(0.0, float(current_score or 0.0) - float(meta.get("community_score") or 0.0))


def final_confidence(base: float, community: float) -> float:
    return round(min(100.0, max(0.0, base + community)), 2)


async def compute_weighted_votes(
    anomaly_id: str,
    db: AsyncSession,
) -> Dict[str, Any]:
    """
    Anomali için ağırlıklı oy istatistiklerini hesaplar.

    Güvenilir doğrulayıcı (trust_score > 55) oyları 2× ağırlıkla sayılır.
    UNCERTAIN oylar oran hesabına dahil edilmez.

    Args:
        anomaly_id: Anomali UUID.
        db: Async veritabanı oturumu.

    Returns:
        Ağırlıklı oy istatistikleri sözlüğü:
        - confirm_count, deny_count, uncertain_count (ağırlıksız)
        - weighted_confirms, weighted_denies (ağırlıklı)
        - total_effective (confirm + deny, ağırlıksız)
        - confirm_ratio (ağırlıklı)
    """
    from app.models.user import User
    from app.models.verification import Verification

    # Tüm doğrulamaları kullanıcı bilgisiyle birlikte çek
    stmt = (
        select(
            Verification.vote,
            User.trust_score,
        )
        .join(User, Verification.user_id == User.id)
        .where(Verification.anomaly_id == anomaly_id)
    )
    result = await db.execute(stmt)
    rows = result.all()

    confirm_count = 0
    deny_count = 0
    uncertain_count = 0
    weighted_confirms = 0.0
    weighted_denies = 0.0

    for row in rows:
        vote = row.vote
        trust = trust_or_default(row.trust_score)

        # Ağırlık: trusted verifier ise 2×
        weight = (
            TRUSTED_VOTE_WEIGHT
            if trust > TRUSTED_VERIFIER_THRESHOLD
            else NORMAL_VOTE_WEIGHT
        )

        if vote == VerificationVote.CONFIRM.value:
            confirm_count += 1
            weighted_confirms += weight
        elif vote == VerificationVote.DENY.value:
            deny_count += 1
            weighted_denies += weight
        elif vote == VerificationVote.UNCERTAIN.value:
            uncertain_count += 1

    total_effective = confirm_count + deny_count
    total_weighted = weighted_confirms + weighted_denies

    confirm_ratio = 0.0
    if total_weighted > 0:
        confirm_ratio = weighted_confirms / total_weighted

    return {
        "confirm_count": confirm_count,
        "deny_count": deny_count,
        "uncertain_count": uncertain_count,
        "weighted_confirms": round(weighted_confirms, 1),
        "weighted_denies": round(weighted_denies, 1),
        "total_effective": total_effective,
        "total_votes": confirm_count + deny_count + uncertain_count,
        "confirm_ratio": round(confirm_ratio, 4),
    }
