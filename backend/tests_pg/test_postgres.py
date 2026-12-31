"""PostGIS'e, satır kilidine ve kısıtlara dayanan davranışlar (SQLite bunları gösteremez)."""

from __future__ import annotations

import asyncio
import uuid
from pathlib import Path
from typing import Any

import pytest
from httpx import AsyncClient
from PIL import Image
from sqlalchemy import func, select, text

from app.db.meta import merge_meta
from app.db.session import AsyncSessionLocal
from app.models import Anomaly, AnomalyImage, User, Verification
from app.services.anomaly_engine import AnomalyCandidate, AnomalyEngine, ScoreBreakdown
from app.services.auth_service import AuthService
from app.tasks import maintenance_tasks

LAT, LNG = 48.3055, -4.5140


def candidate(score: float = 60.0, lat: float = LAT, lng: float = LNG, **extra: Any) -> AnomalyCandidate:
    tile = Image.new("RGB", (8, 8), "gray")
    return AnomalyCandidate(
        category="CENSORED_AREA", lat=lat, lng=lng, confidence_score=score, title="t", description="d",
        score_breakdown=ScoreBreakdown(), provider_images={"esri": tile, "ign": tile},
        source_providers=["esri", "ign"], **extra,
    )


async def add_user(name: str, **extra: Any) -> tuple[User, dict[str, str]]:
    async with AsyncSessionLocal() as session:
        user = User(id=uuid.uuid4(), email=f"{name}@x.io".lower(), username=name, trust_score=50.0, **extra)
        session.add(user)
        await session.commit()
    return user, {"Authorization": f"Bearer {AuthService.create_access_token(str(user.id))}"}


async def save(item: AnomalyCandidate) -> str:
    assert await AnomalyEngine()._save_to_database([item], 16) == 1
    assert item.record_id
    return item.record_id


async def test_yeniden_tarama_tabani_tazeler_oy_katkisini_korur(client: AsyncClient, db: Any, media: Path) -> None:
    """M2 + M3: aynı kayıt güncellenir, topluluk katkısı kalır, eski karolar diskten silinir."""
    first = await save(candidate(60.0))
    old_files = set(media.iterdir())
    for i in range(3):
        _, headers = await add_user(f"oy{i}")
        response = await client.post(f"/api/v1/anomalies/{first}/verify", json={"vote": "CONFIRM"}, headers=headers)
        assert response.status_code == 200, response.text

    assert await save(candidate(70.0, lat=LAT + 0.0001)) == first  # ~11 m: aynı bulgu

    row = (await db.execute(select(Anomaly))).scalar_one()
    assert row.meta_data["base_confidence"] == 70.0 and row.confidence_score == 78.0
    assert row.meta_data["scan_count"] == 2
    files = set(media.iterdir())
    assert len(files) == 2 and not files & old_files
    assert (await db.execute(select(func.count(AnomalyImage.id)))).scalar_one() == 2


async def test_yazilamayan_bulgu_taramayi_dusurur_digerini_bozmaz(db: Any, media: Path) -> None:
    """M1: hata yutulmaz; sağlam aday yazılır, düşenin karosu diskte kalmaz."""
    broken = candidate(lat=10.0, meta_data={"x": object()})
    with pytest.raises(RuntimeError, match="1 bulgu"):
        await AnomalyEngine()._save_to_database([broken, candidate()], 16)
    assert (await db.execute(select(func.count(Anomaly.id)))).scalar_one() == 1
    assert len(list(media.iterdir())) == 2


async def test_esit_anda_iki_oy_tek_kayit(client: AsyncClient, db: Any) -> None:
    """O4: çift tıklama iki oy üretmez, sayaç da bir artar."""
    anomaly_id = await save(candidate())
    user, headers = await add_user("cift")
    url = f"/api/v1/anomalies/{anomaly_id}/verify"
    responses = await asyncio.gather(*(client.post(url, json={"vote": "CONFIRM"}, headers=headers) for _ in range(6)))
    assert {r.status_code for r in responses} == {200}
    assert (await db.execute(select(func.count(Verification.id)))).scalar_one() == 1
    assert (await db.execute(select(User.verified_count).where(User.id == user.id))).scalar_one() == 1


async def test_esit_anda_kayit_409_doner(client: AsyncClient, db: Any) -> None:
    """K1 + K3: yarışta biri kazanır, diğerleri 500 değil 409 alır."""
    responses = await asyncio.gather(*(
        client.post(
            "/api/v1/auth/register",
            json={"email": f"a{i}@example.com", "username": name, "password": "SecurePass1"},
        )
        for i, name in enumerate(["Ayse", "ayse", "AYSE", "aysE"])
    ))
    assert sorted(r.status_code for r in responses) == [201, 409, 409, 409]
    assert (await db.execute(select(func.count(User.id)))).scalar_one() == 1


async def test_ayni_json_alanina_yazan_gorevler_birbirini_silmez(db: Any) -> None:
    """A14."""
    anomaly_id = await save(candidate())

    async def write(key: str) -> None:
        async with AsyncSessionLocal() as session:
            assert await merge_meta(session, anomaly_id, {key: {"status": "ready"}})

    await asyncio.gather(*(write(f"k{i}") for i in range(6)))
    meta = (await db.execute(select(Anomaly.meta_data))).scalar_one()
    assert {f"k{i}" for i in range(6)} <= set(meta) and "score_breakdown" in meta


async def test_mekansal_uclar(client: AsyncClient) -> None:
    """A3, A7, F8: yarıçap, kutu, bölge istatistiği ve biçimsiz kimlik gerçek Postgres'te."""
    await save(candidate(60.0))
    await save(candidate(80.0, lat=41.0, lng=29.0))
    near = (await client.get("/api/v1/anomalies/", params={"lat": LAT, "lng": LNG, "radius_km": 5})).json()
    assert near["pagination"]["total"] == 1
    box = (await client.get("/api/v1/anomalies/", params={"bbox": "26,36,45,42"})).json()
    assert [a["confidence_score"] for a in box["data"]] == [80.0]
    stats = await client.get("/api/v1/maps/region-stats", params={"lat": LAT, "lng": LNG, "radius_km": 5})
    assert stats.status_code == 200, stats.text
    assert (await client.get("/api/v1/anomalies/abc")).status_code == 404


async def test_mesafe_sorgusu_indeksi_kullanir(db: Any) -> None:
    """G5: ifade indeksle birebir eşleşmezse Postgres sessizce tüm tabloyu tarar."""
    stmt = select(Anomaly.id).where(
        func.ST_DWithin(func.geography(Anomaly.geom), func.ST_GeographyFromText("SRID=4326;POINT(0 0)"), 50)
    )
    from sqlalchemy.dialects import postgresql

    sql = str(stmt.compile(dialect=postgresql.dialect(), compile_kwargs={"literal_binds": True}))
    await db.execute(text("SET LOCAL enable_seqscan = off"))
    plan = "\n".join((await db.execute(text(f"EXPLAIN {sql}"))).scalars().all())
    assert "ix_anomalies_geography" in plan


async def test_puan_yeniden_hesabi_kalibre_puani_bozmaz(client: AsyncClient, db: Any) -> None:
    """M5."""
    anomaly_id = await save(candidate(61.5))
    for i in range(3):
        _, headers = await add_user(f"h{i}")
        await client.post(f"/api/v1/anomalies/{anomaly_id}/verify", json={"vote": "CONFIRM"}, headers=headers)
    assert await maintenance_tasks._rescore_all() == [(69.5, 69.5)]
    await db.execute(text("UPDATE anomalies SET confidence_score = 5"))
    await db.commit()
    assert await maintenance_tasks._rescore_all() == [(5.0, 69.5)]


async def test_temizlik_kayitli_ve_wayback_karolarini_bilir(db: Any) -> None:
    """M3: sahipsiz dosya sorgusu iki kaynağı da görür."""
    anomaly_id = await save(candidate())
    async with AsyncSessionLocal() as session:
        snaps = {"status": "ready", "snapshots": [{"image_url": "/media/anomaly_images/w.png"}]}
        await merge_meta(session, anomaly_id, {"history": snaps})
    await save(candidate(lat=1.0))  # history alanı olmayan kayıt sorguyu düşürmez
    names = await asyncio.to_thread(maintenance_tasks._referenced_media)
    urls = (await db.execute(select(AnomalyImage.image_url))).scalars().all()
    assert names == {Path(u).name for u in urls} | {"w.png"} and len(names) == 5


async def test_haftalik_rapor_sorgulari_calisir(monkeypatch: pytest.MonkeyPatch) -> None:
    await save(candidate(90.0))
    from unittest.mock import MagicMock

    monkeypatch.setattr(maintenance_tasks, "_get_sync_redis", MagicMock())
    report = await asyncio.to_thread(maintenance_tasks.generate_weekly_report.run)
    assert report["anomalies"]["total_new"] == 1 and "error" not in report
