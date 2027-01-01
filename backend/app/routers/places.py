"""
places.py — Gizemli yerler için topluluk görüşü.

Yerlerin kendisi derlenmiş içeriktir ve ön yüzde durur (frontend/public/veri). Burada yalnız "açıklandı mı,
hâlâ gizemli mi" oyları tutulur; oy, yerin dosyasındaki kaynaklı durumu değiştirmez.
"""

from __future__ import annotations

import json
from enum import Enum
from functools import lru_cache
from pathlib import Path
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy import delete, func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.session import get_db
from app.models.place_vote import PlaceVote
from app.models.user import User
from app.services.auth_service import get_current_user, get_current_user_optional

router = APIRouter()

PLACE_IDS_FILE = Path(__file__).resolve().parent.parent / "place_ids.json"


class PlaceVoteValue(str, Enum):
    EXPLAINED = "EXPLAINED"
    MYSTERY = "MYSTERY"


class PlaceVoteRequest(BaseModel):
    vote: PlaceVoteValue = Field(..., description="EXPLAINED (açıklandı) ya da MYSTERY (hâlâ gizemli)")


class PlaceVoteSummary(BaseModel):
    place_id: str
    explained: int = 0
    mystery: int = 0
    my_vote: Optional[PlaceVoteValue] = Field(None, description="Girişli kullanıcının oyu")


@lru_cache(maxsize=1)
def place_ids() -> frozenset[str]:
    return frozenset(json.loads(PLACE_IDS_FILE.read_text(encoding="utf-8")))


def valid_place_id(place_id: str) -> str:
    if place_id not in place_ids():
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Böyle bir yer yok.")
    return place_id


async def _summary(db: AsyncSession, place_id: str, user: Optional[User]) -> PlaceVoteSummary:
    rows = await db.execute(
        select(PlaceVote.vote, func.count()).where(PlaceVote.place_id == place_id).group_by(PlaceVote.vote)
    )
    counts = {vote: count for vote, count in rows.all()}
    mine = None
    if user is not None:
        mine = (
            await db.execute(
                select(PlaceVote.vote).where(PlaceVote.place_id == place_id, PlaceVote.user_id == user.id)
            )
        ).scalar_one_or_none()
    return PlaceVoteSummary(
        place_id=place_id,
        explained=counts.get(PlaceVoteValue.EXPLAINED.value, 0),
        mystery=counts.get(PlaceVoteValue.MYSTERY.value, 0),
        my_vote=mine,
    )


@router.get("/{place_id}/votes", response_model=PlaceVoteSummary, summary="Yerin oy özeti")
async def get_votes(
    place_id: str = Depends(valid_place_id),
    user: Optional[User] = Depends(get_current_user_optional),
    db: AsyncSession = Depends(get_db),
) -> PlaceVoteSummary:
    return await _summary(db, place_id, user)


@router.put("/{place_id}/vote", response_model=PlaceVoteSummary, summary="Oy ver ya da oyu değiştir")
async def put_vote(
    body: PlaceVoteRequest,
    place_id: str = Depends(valid_place_id),
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> PlaceVoteSummary:
    mine = select(PlaceVote).where(PlaceVote.place_id == place_id, PlaceVote.user_id == user.id)
    row = (await db.execute(mine)).scalar_one_or_none()
    if row is None:
        try:
            # Aynı anda gelen iki istekten biri tekil kısıta takılır; kayıt o zaman güncellenir.
            async with db.begin_nested():
                db.add(PlaceVote(place_id=place_id, user_id=user.id, vote=body.vote.value))
        except IntegrityError:
            row = (await db.execute(mine)).scalar_one()
    if row is not None:
        row.vote = body.vote.value
    await db.commit()
    return await _summary(db, place_id, user)


@router.delete("/{place_id}/vote", response_model=PlaceVoteSummary, summary="Oyu geri al")
async def delete_vote(
    place_id: str = Depends(valid_place_id),
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> PlaceVoteSummary:
    await db.execute(delete(PlaceVote).where(PlaceVote.place_id == place_id, PlaceVote.user_id == user.id))
    await db.commit()
    return await _summary(db, place_id, user)
