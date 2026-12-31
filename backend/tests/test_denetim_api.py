"""2026-12-30 denetiminde düzeltilen API hataları (docs/denetim-2026-12-30.md; adlarda bulgu no)."""

from __future__ import annotations

import csv
import io
import logging
import uuid
from datetime import datetime, timedelta, timezone
from typing import Any
from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from httpx import AsyncClient
from sqlalchemy import select

from tests.conftest import TestAnomaly, TestAnomalyImage, TestScanJob, TestUser, TestVerification, auth_header


def _anomaly(**overrides: Any) -> TestAnomaly:
    values: dict[str, Any] = {
        "lat": 48.3, "lng": -4.5, "category": "CENSORED_AREA", "confidence_score": 60.0,
        "title": "Deneme", "description": "", "status": "PENDING",
        "source_providers": ["esri"], "detection_methods": [], "meta_data": {},
    }
    return TestAnomaly(**{**values, **overrides})


async def _users(db: Any, count: int, trust: float = 50.0) -> list[TestUser]:
    rows = [
        TestUser(email=f"u{uuid.uuid4().hex[:10]}@x.io", username=f"u{uuid.uuid4().hex[:10]}", trust_score=trust)
        for _ in range(count)
    ]
    db.add_all(rows)
    await db.commit()
    return rows


def _token(user: TestUser) -> str:
    from app.services.auth_service import AuthService

    return AuthService.create_access_token(user_id=str(user.id), role=user.role)


# ── A: uçlar ────────────────────────────────────────────────────────────────


async def test_a2_tarama_hakki_hesaba_yazilir_iade_edilir(client: AsyncClient, user_token: str, test_user, db_session) -> None:
    """A2 + A4: kuyruk yoksa 503, hak ve sayaç geri verilir, iş PENDING'de kalmaz."""
    pipe = MagicMock()
    pipe.execute = AsyncMock(return_value=[1, True])
    redis = AsyncMock()
    redis.pipeline = MagicMock(return_value=pipe)
    task = MagicMock()
    task.apply_async.side_effect = ConnectionError("redis://:gizli@kuyruk")
    before = test_user.submitted_count or 0
    with (
        patch("app.routers.anomalies._get_redis_client", return_value=redis),
        patch("app.tasks.scan_tasks.scan_coordinate", task),
    ):
        response = await client.post(
            "/api/v1/anomalies/scan", json={"lat": 41.0, "lng": 29.0}, headers=auth_header(user_token)
        )
    assert response.status_code == 503
    assert "gizli" not in response.text
    key = pipe.incr.call_args.args[0]
    assert str(test_user.id) in key
    redis.decr.assert_awaited_once_with(key)
    await db_session.refresh(test_user)
    assert (test_user.submitted_count or 0) == before
    job = (
        await db_session.execute(select(TestScanJob).where(TestScanJob.user_id == test_user.id))
    ).scalars().all()[-1]
    assert job.status == "FAILED" and job.completed_at is not None


@pytest.mark.parametrize("path", ["", "/analysis", "/history", "/ml-footprints", "/verifications"])
async def test_a3_bicimsiz_kimlik_404(client: AsyncClient, path: str) -> None:
    response = await client.get(f"/api/v1/anomalies/abc{path}")
    assert response.status_code == 404


async def test_a8_bilinmeyen_tarama_404_kayitli_tarama_durumu_okunur(client: AsyncClient, db_session) -> None:
    result = MagicMock(state="PENDING", result=None)
    done = TestScanJob(status="COMPLETED", center_lat=1, center_lng=1, radius_km=1, anomaly_count=2)
    db_session.add(done)
    await db_session.commit()
    with patch("app.tasks.celery_app.celery_app.AsyncResult", return_value=result):
        missing = await client.get(f"/api/v1/anomalies/scan/{uuid.uuid4()}/status")
        known = await client.get(f"/api/v1/anomalies/scan/{done.id}/status")
    assert missing.status_code == 404
    assert known.json()["status"] == "complete" and known.json()["anomaly_count"] == 2


async def test_a9_hazir_degilken_503(client: AsyncClient) -> None:
    with patch("app.routers.health._check_database", return_value={"status": "disconnected"}):
        assert (await client.get("/api/v1/health/readiness")).status_code == 503


async def test_a9_saglik_ham_hata_sizdirmaz() -> None:
    from app.routers.health import _check_database

    db = MagicMock()
    db.execute = AsyncMock(side_effect=RuntimeError("postgresql://u:gizli@db"))
    assert "gizli" not in str(await _check_database(db))


async def test_a10_csv_formul_calistirmaz_ve_liste_suzgeci_ayni(client: AsyncClient, db_session, admin_token) -> None:
    db_session.add_all([
        _anomaly(title="=HYPERLINK(1)", category="GHOST_BUILDING", confidence_score=91),
        _anomaly(title="öteki", category="HIDDEN_STRUCTURE", confidence_score=92),
    ])
    await db_session.commit()
    response = await client.get(
        "/api/v1/anomalies/export",
        params={"format": "csv", "category": "GHOST_BUILDING,HIDDEN_STRUCTURE", "min_confidence": 90},
        headers=auth_header(admin_token),
    )
    assert response.status_code == 200, response.text
    rows = list(csv.reader(io.StringIO(response.text.lstrip("\ufeff"))))
    cells = [c for r in rows[1:] for c in r]
    assert "'=HYPERLINK(1)" in cells and "öteki" in cells


async def test_a11_esit_tarihte_sayfalar_kayit_atlamaz(client: AsyncClient, db_session) -> None:
    same = datetime(2030, 1, 1, tzinfo=timezone.utc)
    rows = [_anomaly(detected_at=same, confidence_score=77, category="IMAGE_DISCREPANCY") for _ in range(9)]
    db_session.add_all(rows)
    await db_session.commit()
    seen: list[str] = []
    for page in (1, 2, 3):
        data = (await client.get("/api/v1/anomalies/", params={"page": page, "limit": 3})).json()
        seen += [item["id"] for item in data["data"]]
    assert seen == sorted(seen, reverse=seen[0] > seen[-1]) and len(set(seen)) == 9


async def test_f8_kutu_suzgeci_180_meridyenini_asar(client: AsyncClient, db_session) -> None:
    db_session.add_all([_anomaly(lat=-17, lng=179.5, title="batı"), _anomaly(lat=-17, lng=-179.5, title="doğu")])
    await db_session.commit()
    data = (await client.get("/api/v1/anomalies/", params={"bbox": "179,-18,-179,-16"})).json()
    assert {"batı", "doğu"} <= {i["title"] for i in data["data"]}
    narrow = (await client.get("/api/v1/anomalies/", params={"bbox": "179,-18,180,-16"})).json()
    assert "doğu" not in {i["title"] for i in narrow["data"]}
    assert (await client.get("/api/v1/anomalies/", params={"bbox": "1,2,3"})).status_code == 422


async def test_f19_liste_butun_kaynak_karolarini_dondurur(client: AsyncClient, db_session, test_anomaly) -> None:
    """Keşfet aynı yerin karolarını yan yana gösterir; tek küçük resim karşılaştırma değildir."""
    for provider in ("maptiler", "esri"):
        db_session.add(
            TestAnomalyImage(
                id=str(uuid.uuid4()),
                anomaly_id=test_anomaly.id,
                provider=provider,
                image_url=f"/media/anomaly_images/{provider}.png",
                captured_at=datetime.now(timezone.utc),
            )
        )
    await db_session.commit()

    body = (await client.get("/api/v1/anomalies/", params={"min_confidence": 0, "limit": 100})).json()
    row = next(item for item in body["data"] if item["id"] == str(test_anomaly.id))
    assert row["tiles"] == [
        {"provider": "esri", "image_url": "/media/anomaly_images/esri.png"},
        {"provider": "maptiler", "image_url": "/media/anomaly_images/maptiler.png"},
    ]


async def test_a12_istek_kimligi_suzulur(client: AsyncClient) -> None:
    bad = await client.get("/api/v1/health/liveness", headers={"X-Request-ID": "a b<script>"})
    good = await client.get("/api/v1/health/liveness", headers={"X-Request-ID": "abc-123"})
    assert uuid.UUID(bad.headers["X-Request-ID"])
    assert good.headers["X-Request-ID"] == "abc-123"


def test_a13_uretimde_varsayilan_anahtar_reddedilir() -> None:
    from app.config import Settings

    with pytest.raises(ValueError, match="SECRET_KEY"):
        Settings(ENVIRONMENT="production", SECRET_KEY="kisa")
    assert Settings(ENVIRONMENT="production", SECRET_KEY="x" * 48).is_production


# ── K: kimlik ───────────────────────────────────────────────────────────────


async def test_k3_kullanici_adi_harf_farkiyla_alinamaz(client: AsyncClient) -> None:
    name = f"Ayse{uuid.uuid4().hex[:6]}"
    body = {"email": f"{name}@x.io".lower(), "username": name, "password": "SecurePass1"}
    assert (await client.post("/api/v1/auth/register", json=body)).status_code == 201
    copy = {**body, "email": f"b{name}@x.io".lower(), "username": name.upper()}
    assert (await client.post("/api/v1/auth/register", json=copy)).status_code == 409


async def test_k2_hesap_yokken_de_sifre_ozeti_hesaplanir(client: AsyncClient) -> None:
    from app.services.auth_service import AuthService

    with patch.object(AuthService, "verify_password", return_value=False) as verify:
        response = await client.post("/api/v1/auth/login", json={"email": "yok@x.io", "password": "Whatever1"})
    assert response.status_code == 401
    verify.assert_called_once()


async def test_k2_72_bayt_ustu_sifre_reddedilir(client: AsyncClient) -> None:
    response = await client.post(
        "/api/v1/auth/register",
        json={"email": "uzun@x.io", "username": "uzunsifre", "password": "Aa1" + "ş" * 40},
    )
    assert response.status_code in (400, 422)


async def test_k4_devre_disi_hesap_yanlis_sifrede_bildirilmez(client: AsyncClient, db_session) -> None:
    from app.services.auth_service import AuthService

    user = TestUser(
        email="kapali@x.io", username="kapali", is_active=False, hashed_password=AuthService.hash_password("DogruSifre1")
    )
    db_session.add(user)
    await db_session.commit()
    wrong = await client.post("/api/v1/auth/login", json={"email": user.email, "password": "YanlisSifre1"})
    right = await client.post("/api/v1/auth/login", json={"email": user.email, "password": "DogruSifre1"})
    assert wrong.status_code == 401
    assert right.status_code == 403


# ── O: oylama ───────────────────────────────────────────────────────────────


async def test_o1_o2_oy_degisince_puan_birikmez(client: AsyncClient, db_session) -> None:
    anomaly = _anomaly(confidence_score=60.0)
    db_session.add(anomaly)
    users = await _users(db_session, 3)
    url = f"/api/v1/anomalies/{anomaly.id}/verify"
    for user in users:
        last = await client.post(url, json={"vote": "CONFIRM"}, headers=auth_header(_token(user)))
    assert last.json()["new_confidence_score"] == 68.0
    for _ in range(3):
        last = await client.post(url, json={"vote": "CONFIRM"}, headers=auth_header(_token(users[0])))
    assert last.json()["new_confidence_score"] == 68.0
    # Oy değişince istatistik yeni oyla hesaplanır: 2 onay / 3 oy → 8 × 2/3
    last = await client.post(url, json={"vote": "DENY"}, headers=auth_header(_token(users[0])))
    assert last.json()["new_confidence_score"] == pytest.approx(65.33, abs=0.01)
    await db_session.refresh(anomaly)
    assert anomaly.meta_data["base_confidence"] == 60.0


async def test_o3_puan_yuzu_asmaz(client: AsyncClient, db_session) -> None:
    anomaly = _anomaly(confidence_score=97.0)
    db_session.add(anomaly)
    for user in await _users(db_session, 3):
        last = await client.post(
            f"/api/v1/anomalies/{anomaly.id}/verify", json={"vote": "CONFIRM"}, headers=auth_header(_token(user))
        )
    assert last.json()["new_confidence_score"] == 100.0


async def test_o5_durum_gidip_gelince_odul_tekrarlanmaz(client: AsyncClient, db_session) -> None:
    anomaly = _anomaly()
    db_session.add(anomaly)
    users = await _users(db_session, 10)
    url = f"/api/v1/anomalies/{anomaly.id}/verify"
    for user in users:
        await client.post(url, json={"vote": "CONFIRM"}, headers=auth_header(_token(user)))
    await db_session.refresh(anomaly)
    await db_session.refresh(users[0])
    assert anomaly.status == "VERIFIED"
    once = users[0].trust_score
    assert once > 50
    # Üç kişi dönünce doğrulanmışlık düşebilir, geri dönünce yeniden gelir: ödül bir kez kalmalı.
    for vote in ("DENY", "CONFIRM"):
        for user in users[1:4]:
            await client.post(url, json={"vote": vote}, headers=auth_header(_token(user)))
    await db_session.refresh(users[0])
    assert users[0].trust_score == once


async def test_m16_yorum_duz_metin_saklanir(client: AsyncClient, db_session, test_anomaly, user_token) -> None:
    text = "Fransa'da \"onarım\" var, on yıl = eski <harita>"
    response = await client.post(
        f"/api/v1/anomalies/{test_anomaly.id}/verify",
        json={"vote": "UNCERTAIN", "comment": text}, headers=auth_header(user_token),
    )
    assert response.status_code == 200, response.text
    rows = (
        await db_session.execute(select(TestVerification.comment).where(TestVerification.anomaly_id == test_anomaly.id))
    ).scalars().all()
    assert text in rows


# ── M14: log maskesi ────────────────────────────────────────────────────────


def test_m14_log_anahtari_ve_istisna_metnini_maskeler(capsys: pytest.CaptureFixture[str]) -> None:
    from app.utils.logger import configure_logging

    root = logging.getLogger()
    handlers, level = root.handlers[:], root.level
    try:
        configure_logging(environment="production")
        log = logging.getLogger("deneme")
        try:
            raise RuntimeError("GET https://api.maptiler.com/t.jpg?key=COKGIZLI 403")
        except RuntimeError as exc:
            log.exception("düştü: %s", exc)
        log.warning("token=COKGIZLI")
    finally:
        root.handlers[:], root.level = handlers, level
    out = capsys.readouterr().out
    assert "REDACTED" in out and "COKGIZLI" not in out


# ── Bakım ───────────────────────────────────────────────────────────────────


async def test_m17_desenle_temizlik_bos_ilk_sayfada_durmaz(monkeypatch: pytest.MonkeyPatch) -> None:
    from app.utils import cache

    redis = AsyncMock()
    redis.scan = AsyncMock(side_effect=[(7, []), (0, ["a", "b"])])
    monkeypatch.setattr(cache, "redis_client", redis)
    await cache.invalidate_pattern("x:*")
    redis.delete.assert_awaited_once_with("a", "b")


def test_history_suresi_gecince_yeniden_denenir() -> None:
    from app.routers.anomalies import _history_due

    now = datetime.now(timezone.utc)
    assert _history_due(None, now)
    assert not _history_due({"status": "pending", "queued_at": now.isoformat()}, now)
    assert _history_due({"status": "pending", "queued_at": (now - timedelta(hours=2)).isoformat()}, now)


def test_sinir_iletisi_bekleme_suresini_soyler():
    """Kayıt sınırı saatliktir; "lütfen bekleyin" kullanıcıyı dakikada bir denemeye iter."""
    from app.middleware.rate_limiter import _wait_text

    assert [_wait_text(s) for s in (0, 59, 60, 61, 1597)] == ["1 saniye", "59 saniye", "1 dakika", "2 dakika", "27 dakika"]
