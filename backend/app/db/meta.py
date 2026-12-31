"""Bulgunun ``meta_data`` alanına çakışmasız yazma."""

from __future__ import annotations

from typing import Any, Dict, Optional

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession


async def lock_anomaly(session: AsyncSession, anomaly_id: Any) -> Optional[Any]:
    """Kaydı satır kilidiyle ve güncel haliyle okur; kilit işlem bitince kalkar."""
    from app.models.anomaly import Anomaly

    stmt = (
        select(Anomaly)
        .where(Anomaly.id == anomaly_id)
        .with_for_update()
        .execution_options(populate_existing=True)
    )
    return (await session.execute(stmt)).scalar_one_or_none()


async def merge_meta(session: AsyncSession, anomaly_id: Any, patch: Dict[str, Any]) -> bool:
    """
    ``meta_data``'ya yalnız verilen anahtarları yazar ve işlemi tamamlar.

    Zaman serisi ile bina izi görevleri aynı JSON alanına aynı anda yazar. Eskiden ikisi de alanı
    okuyup bütününü geri yazıyordu: geç biten, diğerinin sonucunu siliyordu.
    """
    anomaly = await lock_anomaly(session, anomaly_id)
    if anomaly is None:
        await session.rollback()
        return False
    # JSONB değişikliği yeni sözlükle atanır; yerinde değiştirmeyi SQLAlchemy görmez.
    anomaly.meta_data = {**(anomaly.meta_data or {}), **patch}
    await session.commit()
    return True
