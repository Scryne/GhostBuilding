"""2026-12-30 denetiminde düzeltilen motor ve görev hataları (docs/denetim-2026-12-30.md)."""

from __future__ import annotations

import os
import time
from pathlib import Path
from typing import Any
from unittest.mock import AsyncMock, MagicMock

import numpy as np
import pytest
from celery.exceptions import Retry
from PIL import Image, ImageFilter

from app.services import anomaly_engine, ml_footprints_service
from app.services.analyzers.blur_detector import BlurDetector, censorship_baseline, censorship_to_score
from app.services.analyzers.geospatial_analyzer import Detection, GeospatialAnalyzer, tile_bbox_containing
from app.services.analyzers.pixel_diff import PixelDiffAnalyzer, diff_baseline
from app.services.osm_collector import _overpass_element_to_building
from app.services.satellite_fetcher import NASAGIBSFetcher
from app.services.tile_fetcher import WaybackFetcher, lat_lng_to_tile
from app.tasks import maintenance_tasks, scan_tasks


def _noise(seed: int) -> Image.Image:
    return Image.fromarray(np.random.default_rng(seed).integers(0, 255, (256, 256, 3), dtype=np.uint8))


# ── M9, M10: kaynak sayısına göre taban ─────────────────────────────────────


def test_m10_yarisindan_az_keskin_kaynak_uc_kaynakta_isaretlenir() -> None:
    sharp = _noise(1).filter(ImageFilter.GaussianBlur(0.6))
    blurred = _noise(2).filter(ImageFilter.GaussianBlur(1.2))
    detector = BlurDetector()
    three = detector.compare_blur_across_providers({"esri": blurred, "maptiler": sharp, "ign": sharp})
    assert any("+30" in reason for reason in three.reasons)
    # İki kaynakta çözünürlük farkı sıradandır; kural orada çalışmaz.
    two = detector.compare_blur_across_providers({"esri": blurred, "maptiler": sharp})
    assert not any("+30" in reason for reason in two.reasons)


def test_m10_sansur_puani_kendi_kaynak_sayisinin_tabanina_gore() -> None:
    for count in (2, 3):
        p90, p99 = censorship_baseline(count)
        assert censorship_to_score(p90, count) == 0.0
        assert censorship_to_score(p99, count) == pytest.approx(50.0 if p99 > p90 else 0.0)
        assert 50.0 < censorship_to_score(p99 + 1, count) < censorship_to_score(100.0, count) == 100.0
    assert censorship_baseline(2) != censorship_baseline(3)


def test_m9_uc_kaynakta_uyumsuzluk_uc_kaynakli_tabanla_sayilir() -> None:
    two, three = diff_baseline(2)[0], diff_baseline(3)[0]
    value = (min(two, three) + max(two, three)) / 2
    pair = MagicMock(provider_a="a", provider_b="b")
    pair.diff_result.diff_score = value
    pair.diff_result.structural_similarity = 1.0
    assert PixelDiffAnalyzer._calculate_anomaly([pair], ["a", "b"])[1] == (2 if value > two else 0)
    assert PixelDiffAnalyzer._calculate_anomaly([pair], ["a", "b", "c"])[1] == (2 if value > three else 0)


# ── M8: bina dedektörü kolu ─────────────────────────────────────────────────


def _way(lat: float, lng: float, size: float = 0.0002) -> dict[str, Any]:
    ring = [(lat, lng), (lat, lng + size), (lat + size, lng + size), (lat + size, lng), (lat, lng)]
    return {"type": "way", "id": 1, "tags": {"building": "yes"},
            "geometry": [{"lat": a, "lon": b} for a, b in ring]}


def test_m8_dedektor_kolu_karonun_gercek_sinirlariyla_calisir() -> None:
    lat, lng, zoom = 41.0082, 28.9784, 16
    box = tile_bbox_containing(lat, lng, zoom)
    assert box.south <= lat <= box.north and box.west <= lng <= box.east
    assert lat_lng_to_tile(box.center_lat, box.center_lng, zoom) == lat_lng_to_tile(lat, lng, zoom)

    seen = _overpass_element_to_building(_way(box.center_lat, box.center_lng))
    missing = _overpass_element_to_building({**_way(box.south + 0.0005, box.west + 0.0005), "id": 2})
    outside = _overpass_element_to_building({**_way(box.north + 0.01, box.east + 0.01), "id": 3})
    assert seen and missing and outside

    def to_pixel(lat_: float, lng_: float) -> tuple[float, float]:
        return (
            (lng_ - box.west) / (box.east - box.west) * 256,
            (box.north - lat_) / (box.north - box.south) * 256,
        )

    x1, y2 = to_pixel(box.center_lat, box.center_lng)
    x2, y1 = to_pixel(box.center_lat + 0.0002, box.center_lng + 0.0002)
    from app.services.analyzers.geospatial_analyzer import BBox

    detector = MagicMock()
    detector.detect_buildings.return_value = [
        Detection(bbox=BBox(x1, y1, x2, y2), confidence=0.9, class_name="building", class_id=0)
    ]
    result = GeospatialAnalyzer(building_detector=detector).analyze(
        lat, lng, zoom, [seen, missing, outside], Image.new("RGB", (256, 256))
    )
    assert [g.osm_id for g in result.ghost_buildings] == [2]  # karo dışındaki bina hayalet sayılmaz
    assert result.osm_building_count == 2


def test_m8_iliski_geometrisi_uyelerden_kurulur() -> None:
    def part(points: list[tuple[float, float]], role: str = "outer") -> dict[str, Any]:
        return {"type": "way", "role": role, "geometry": [{"lat": a, "lon": b} for a, b in points]}

    building = _overpass_element_to_building({
        "type": "relation", "id": 9, "tags": {"building": "yes"},
        "members": [
            part([(0, 0), (0, 0.001)]),
            part([(0.001, 0), (0.001, 0.001), (0, 0.001)]),  # ters yönlü parça
            part([(0.001, 0), (0, 0)]),
            part([(0.0004, 0.0004), (0.0004, 0.0006), (0.0006, 0.0006), (0.0004, 0.0004)], "inner"),
        ],
    })
    assert building is not None
    assert building.geometry["type"] == "Polygon"
    assert building.area_m2 == pytest.approx(111.32**2, rel=0.01)


# ── M11, M13: kaynaklar ─────────────────────────────────────────────────────


async def test_m11_wayback_son_yili_dusurmez(monkeypatch: pytest.MonkeyPatch) -> None:
    from datetime import datetime

    releases = [
        {"release": n, "date": datetime(2010 + n, 1, 1), "url_template": f"https://w/{n}/"} for n in range(16)
    ]
    monkeypatch.setattr(WaybackFetcher, "list_releases", AsyncMock(return_value=releases))

    async def image(self: Any, url: str) -> Image.Image:
        return _noise(int(url.split("/")[3]))

    monkeypatch.setattr(WaybackFetcher, "fetch_snapshot_image", image)
    async with WaybackFetcher() as wb:
        snaps = await wb.fetch_historical(41, 29, 16, datetime(2000, 1, 1), datetime(2030, 1, 1))
    assert snaps[-1]["release"] == 15


def test_m13_gibs_karosu_matris_olculerine_uyar() -> None:
    # z6: kenar 4,5°; İstanbul sütun 46, satır 10 (canlı serviste doğrulandı).
    assert NASAGIBSFetcher._lat_lng_to_gibs_tile(41.0, 29.0, 6) == (46, 10)


async def test_m13_ml_indirmesi_yarim_dosya_birakmaz(tmp_path: Path) -> None:
    class Stream:
        async def __aenter__(self) -> "Stream":
            return self

        async def __aexit__(self, *_: Any) -> None: ...

        def raise_for_status(self) -> None: ...

        async def aiter_bytes(self, _: int) -> Any:
            yield b"yarim"
            raise ConnectionError("koptu")

    client = MagicMock()
    client.stream.return_value = Stream()
    with pytest.raises(ConnectionError):
        await ml_footprints_service._download(client, "https://x", tmp_path / "a.csv.gz")
    assert list(tmp_path.iterdir()) == []


# ── M4, M6: görevler ────────────────────────────────────────────────────────


@pytest.fixture
def job_log(monkeypatch: pytest.MonkeyPatch) -> dict[str, list[Any]]:
    log: dict[str, list[Any]] = {"job": [], "progress": []}
    monkeypatch.setattr(scan_tasks, "_update_scan_job_status", lambda _id, s, **k: log["job"].append((s, k)))
    monkeypatch.setattr(scan_tasks, "_update_progress", lambda _id, p, step, **k: log["progress"].append((p, step)))
    monkeypatch.setattr(
        anomaly_engine.AnomalyEngine, "analyze", AsyncMock(side_effect=RuntimeError("postgresql://u:gizli@db"))
    )
    return log


def _run_scan(retries: int, **kwargs: Any) -> Any:
    task = scan_tasks.scan_coordinate
    task.push_request(id="t1", retries=retries, called_directly=False, is_eager=True)
    try:
        return task.run(41.0, 29.0, scan_job_id="j1", **kwargs)
    finally:
        task.pop_request()


def test_m4_deneme_kaldikca_basarisiz_gorunmez(job_log: dict[str, list[Any]], monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(scan_tasks.scan_coordinate, "retry", MagicMock(side_effect=Retry("sonra")))
    with pytest.raises(Retry):
        _run_scan(0)
    assert [s for s, _ in job_log["job"]] == ["RUNNING"]
    assert job_log["progress"][-1][0] >= 0 and "yeniden denenecek" in job_log["progress"][-1][1]


def test_m4_son_denemede_basarisiz_ve_sirsiz_ileti(job_log: dict[str, list[Any]]) -> None:
    with pytest.raises(RuntimeError):
        _run_scan(scan_tasks.scan_coordinate.max_retries)
    status, extra = job_log["job"][-1]
    assert status == "FAILED" and extra["completed_at"] is not None
    percent, message = job_log["progress"][-1]
    assert percent == -1 and "gizli" not in message


def test_m6_bolge_parcasi_dususe_toplam_kaybolmaz(job_log: dict[str, list[Any]]) -> None:
    failed = _run_scan(scan_tasks.scan_coordinate.max_retries, batch_member=True)
    assert failed["errors"]
    good = {"building_count": 0, "anomalies": [{"id": "a"}], "tile_count": 2}
    scan_tasks._aggregate_batch_results.run([good, failed], scan_job_id="b")
    assert job_log["job"][-1][0] == "COMPLETED" and job_log["job"][-1][1]["anomaly_count"] == 1
    scan_tasks._aggregate_batch_results.run([failed, failed], scan_job_id="b")
    assert job_log["job"][-1][0] == "FAILED"
    scan_tasks._mark_batch_failed.run("istek", "hata", "iz", scan_job_id="b", batch_task_id="t")
    assert job_log["job"][-1][0] == "FAILED"


# ── M3: disk ────────────────────────────────────────────────────────────────


def _old(path: Path, size: int = 4, age_days: float = 3) -> Path:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(b"x" * size)
    stamp = time.time() - age_days * 86400
    os.utime(path, (stamp, stamp))
    return path


def test_m3_temizlik_yalniz_sahipsiz_dosyayi_siler(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(maintenance_tasks.settings, "STORAGE_ROOT", str(tmp_path))
    monkeypatch.setattr(maintenance_tasks, "_referenced_media", lambda: {"kayitli.png"})
    monkeypatch.setattr(maintenance_tasks, "ML_CACHE_MAX_BYTES", 10)
    kept = _old(tmp_path / "anomaly_images/kayitli.png")
    orphan = _old(tmp_path / "anomaly_images/sahipsiz.png")
    fresh = _old(tmp_path / "anomaly_images/yeni.png", age_days=0)
    heatmap = _old(tmp_path / "blur_results/blur_heatmap_1.png")
    recent = _old(tmp_path / "ml_footprints/a.csv.gz", size=8, age_days=1)
    stale = _old(tmp_path / "ml_footprints/b.csv.gz", size=8, age_days=9)
    index = _old(tmp_path / "ml_footprints/dataset-links.csv", age_days=9)
    satellite = _old(tmp_path / "satellite/2020-01-01/x.jpg")

    result = maintenance_tasks.cleanup_old_images.run()

    assert result["errors"] == []
    assert kept.exists() and fresh.exists() and recent.exists() and index.exists()
    assert not any(p.exists() for p in (orphan, heatmap, stale, satellite))


# ── M15: ölçüm ──────────────────────────────────────────────────────────────


def test_m15_basarisiz_gorev_basari_sayilmaz() -> None:
    from app.utils import celery_signals
    from app.utils.metrics import active_scans, celery_task_total

    task = MagicMock()
    task.name = celery_signals.SCAN_TASK

    def count(status: str) -> float:
        return celery_task_total.labels(task_name=task.name, status=status)._value.get()

    before = count("success"), count("failure"), active_scans._value.get()
    celery_signals.on_task_prerun(task_id="x", task=task)
    assert active_scans._value.get() == before[2] + 1
    celery_signals.on_task_postrun(task_id="x", task=task, state="FAILURE")
    assert (count("success"), count("failure"), active_scans._value.get()) == (before[0], before[1] + 1, before[2])


def test_m15_butun_gorevler_isci_kuyruguna_yonlenir() -> None:
    from app.tasks.celery_app import celery_app

    routes = celery_app.conf.task_routes
    names = [n for n in celery_app.tasks if n.startswith("app.tasks.scan_tasks.")]
    assert names and all(n in routes for n in names)


def test_isci_acilis_sinyalleri_calisir() -> None:
    """İşçinin log kurulumu ancak gerçek açılışta koşar; ayar adı yanlışsa işçi hiç başlamaz."""
    import logging

    from celery import signals

    import app.tasks.celery_app  # noqa: F401

    root = logging.getLogger()
    handlers, level = root.handlers[:], root.level
    try:
        results = signals.setup_logging.send(sender=None) + signals.worker_init.send(sender=None)
    finally:
        root.handlers[:], root.level = handlers, level
    assert results
    assert [r for _, r in results if isinstance(r, Exception)] == []


def test_kurulu_kombu_redis_surumunu_kabul_eder() -> None:
    """Uyumsuz üçlüde işçi açılır açılmaz VersionMismatch ile düşüyordu."""
    from kombu import Connection

    with Connection("redis://127.0.0.1:1/0") as connection:
        assert connection.transport.channel_errors
        assert connection.transport.Channel._get_client(MagicMock(global_keyprefix=""))


def test_esri_gorsel_olmayan_yerde_yer_tutucu_istemez() -> None:
    """Okyanus ortasında "Map data not yet available" resmi %100 puanlı bulgu üretiyordu."""
    from app.services.tile_fetcher import PROVIDER_URL_TEMPLATES, TileProvider

    assert PROVIDER_URL_TEMPLATES[TileProvider.ESRI].endswith("?blankTile=false")


@pytest.mark.parametrize(
    ("unreachable", "retried", "message"),
    [([], False, "karada bir nokta seçin"), (["esri"], True, "yeniden denenecek")],
)
def test_goruntusu_olmayan_nokta_bosuna_denenmez(
    job_log: dict[str, list[Any]], monkeypatch: pytest.MonkeyPatch,
    unreachable: list[str], retried: bool, message: str,
) -> None:
    """Okyanusta görev bir dakika boyunca "kaynaklara ulaşılamadı" deyip dört kez deniyordu."""

    async def analyze(self: Any, *_: Any) -> list[Any]:
        self.last_run = {"tile_count": 1, "providers": ["maptiler"], "unreachable": unreachable}
        return []

    monkeypatch.setattr(anomaly_engine.AnomalyEngine, "analyze", analyze)
    monkeypatch.setattr(scan_tasks.scan_coordinate, "retry", MagicMock(side_effect=Retry("sonra")))
    with pytest.raises(Retry if retried else scan_tasks.NoImagery):
        _run_scan(0)
    assert message in job_log["progress"][-1][1]


async def test_karo_yok_ile_kaynak_yok_ayrilir(monkeypatch: pytest.MonkeyPatch) -> None:
    import httpx

    from app.services.tile_fetcher import TileFetcher, TileProvider

    codes = {"server.arcgisonline.com": 404, "api.maptiler.com": 403, "data.geopf.fr": 404}

    async def reply(request: httpx.Request) -> httpx.Response:
        return httpx.Response(codes[request.url.host], request=request)

    async with TileFetcher(use_cache=False) as fetcher:
        fetcher._client = httpx.AsyncClient(transport=httpx.MockTransport(reply))
        providers = [TileProvider.ESRI, TileProvider.MAPTILER, TileProvider.IGN]
        assert await fetcher.fetch_all_providers(48.0, 2.0, 16, providers=providers) == {}
    assert fetcher.unreachable == ["maptiler"]  # reddedilen anahtar "görüntü yok" sayılmaz


def test_sifre_dogrulama_bozuk_hash_ve_eski_uzun_sifre() -> None:
    from app.services.auth_service import AuthService

    old = "$2b$12$"  # yarım kalmış hash
    assert AuthService.verify_password("x", old) is False
    stored = AuthService.hash_password("a" * 72)
    assert AuthService.verify_password("a" * 72, stored)
    assert not AuthService.verify_password("a" * 71, stored)
