"""
maintenance_tasks.py — Bakım ve temizlik görevleri.

Periyodik olarak çalışan görevler:
- Eski tile/uydu görüntülerini temizle
- Süresi dolmuş cache girişlerini sil
- Anomali güven skorlarını yeniden hesapla
- Haftalık rapor oluştur
"""

from __future__ import annotations

import json
import shutil
import time
from collections.abc import Iterable
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Dict, List, Set, Tuple

from celery.utils.log import get_task_logger

from app.tasks.async_bridge import run_async as _run_async
from app.tasks.celery_app import celery_app
from app.config import settings
from app.services.community import (
    base_confidence,
    community_score,
    compute_weighted_votes,
    final_confidence,
)

logger = get_task_logger(__name__)

# ---------------------------------------------------------------------------
# Yardımcı
# ---------------------------------------------------------------------------


def _get_sync_redis():
    """Senkron Redis client döndürür."""
    import redis

    return redis.from_url(settings.REDIS_URL, decode_responses=True)


def _get_sync_engine():
    """Senkron SQLAlchemy engine oluşturur."""
    from sqlalchemy import create_engine

    sync_url = settings.DATABASE_URL.replace(
        "postgresql+asyncpg", "postgresql+psycopg2"
    )
    return create_engine(sync_url)


# ---------------------------------------------------------------------------
# Task: cleanup_old_images
# ---------------------------------------------------------------------------

# Yeni yazılmış ama kaydı henüz kesinleşmemiş dosya silinmesin.
ORPHAN_MIN_AGE_S = 24 * 3600
# Tek bir ülke karesi yüzlerce MB olabilir; önbellek toplamı bununla sınırlanır.
ML_CACHE_MAX_BYTES = 2 * 1024**3


def _remove(files: Iterable[Path]) -> Tuple[int, int]:
    count = size = 0
    for path in files:
        length = path.stat().st_size
        path.unlink()
        count += 1
        size += length
    return count, size


def _referenced_media() -> Set[str]:
    """Veritabanının gösterdiği bütün karo dosya adları (kanıt karoları + Wayback kareleri)."""
    from sqlalchemy import text

    engine = _get_sync_engine()
    try:
        with engine.connect() as conn:
            urls = conn.execute(
                text("""
                    SELECT image_url FROM anomaly_images
                    UNION ALL
                    SELECT snap->>'image_url'
                    FROM anomalies, jsonb_array_elements(meta_data->'history'->'snapshots') AS snap
                    WHERE jsonb_typeof(meta_data->'history'->'snapshots') = 'array'
                """)
            ).scalars().all()
    finally:
        engine.dispose()
    return {Path(url).name for url in urls if url}


def _sweep_orphan_media() -> Tuple[int, int]:
    root = Path(settings.STORAGE_ROOT) / "anomaly_images"
    if not root.exists():
        return 0, 0
    # Dosya listesi sorgudan ÖNCE alınır: arada yazılan yeni karo sahipsiz sanılmaz.
    cutoff = time.time() - ORPHAN_MIN_AGE_S
    old = [p for p in root.glob("*.png") if p.stat().st_mtime < cutoff]
    keep = _referenced_media() if old else set()
    return _remove(p for p in old if p.name not in keep)


def _sweep_blur_results() -> Tuple[int, int]:
    cutoff = time.time() - ORPHAN_MIN_AGE_S
    root = Path(settings.STORAGE_ROOT) / "blur_results"
    return _remove(p for p in list(root.glob("blur_heatmap_*.png")) if p.stat().st_mtime < cutoff)


def _sweep_ml_cache() -> Tuple[int, int]:
    root = Path(settings.STORAGE_ROOT) / "ml_footprints"
    cutoff = time.time() - ORPHAN_MIN_AGE_S
    doomed = [p for p in root.glob("*.part") if p.stat().st_mtime < cutoff]  # yarım kalmış indirmeler
    kept = 0
    for path in sorted(root.glob("*.csv.gz"), key=lambda p: p.stat().st_mtime, reverse=True):
        kept += path.stat().st_size
        if kept > ML_CACHE_MAX_BYTES:
            doomed.append(path)
    return _remove(doomed)


@celery_app.task(
    name="app.tasks.maintenance_tasks.cleanup_old_images",
    max_retries=3,
    default_retry_delay=60,
    acks_late=True,
)
def cleanup_old_images(max_age_days: int = 30) -> Dict[str, Any]:
    """
    Belirtilen günden eski tile ve uydu görüntülerini siler.

    - ``satellite/<tarih>/``: max_age_days'ten eski klasörler
    - ``anomaly_images/``: hiçbir kaydın göstermediği, bir günden eski kanıt karoları
    - ``blur_results/``: motorun eskiden her taramada yazdığı, hiçbir yerde gösterilmeyen haritalar
    - ``ml_footprints/``: önbellek tavanı aşılınca en uzun süredir kullanılmayan dosyalar

    Args:
        max_age_days: Maksimum yaş (gün). Varsayılan 30.

    Returns:
        Temizlik sonuç sözlüğü:
        - deleted_dirs: Silinen klasör sayısı
        - deleted_files: Silinen dosya sayısı
        - freed_bytes: Serbest bırakılan disk alanı (byte)
        - errors: Hata listesi
    """
    logger.info(
        "Eski görüntü temizliği başlıyor (max_age=%d gün)", max_age_days
    )

    storage_root = Path(settings.STORAGE_ROOT) / "satellite"
    cutoff_date = datetime.now(timezone.utc) - timedelta(days=max_age_days)

    deleted_dirs = 0
    deleted_files = 0
    freed_bytes = 0
    errors: List[str] = []

    for label, sweep in (
        ("kanıt karoları", _sweep_orphan_media),
        ("bulanıklık haritaları", _sweep_blur_results),
        ("bina izi önbelleği", _sweep_ml_cache),
    ):
        try:
            count, size = sweep()
            deleted_files += count
            freed_bytes += size
        except Exception as exc:
            logger.error("Temizlik hatası (%s): %s", label, exc)
            errors.append(f"{label}: {exc}")

    try:
        # satellite/{date}/ klasörlerini tara
        for date_dir in sorted(storage_root.iterdir()) if storage_root.exists() else []:
            if not date_dir.is_dir():
                continue

            # Klasör adından tarihi çıkar (YYYY-MM-DD formatı)
            try:
                dir_date = datetime.strptime(date_dir.name, "%Y-%m-%d")
                dir_date = dir_date.replace(tzinfo=timezone.utc)
            except ValueError:
                logger.debug("Geçersiz tarih klasörü atlanıyor: %s", date_dir.name)
                continue

            if dir_date >= cutoff_date:
                continue

            # Eski klasör — sil
            try:
                dir_size = sum(
                    f.stat().st_size for f in date_dir.rglob("*") if f.is_file()
                )
                file_count = sum(1 for f in date_dir.rglob("*") if f.is_file())

                shutil.rmtree(date_dir)

                deleted_dirs += 1
                deleted_files += file_count
                freed_bytes += dir_size

                logger.info(
                    "Silindi: %s (%d dosya, %.1f MB)",
                    date_dir.name,
                    file_count,
                    dir_size / (1024 * 1024),
                )

            except Exception as exc:
                error_msg = f"Silme hatası ({date_dir.name}): {exc}"
                logger.error(error_msg)
                errors.append(error_msg)

    except Exception as exc:
        error_msg = f"Dizin tarama hatası: {exc}"
        logger.error(error_msg)
        errors.append(error_msg)

    result = {
        "deleted_dirs": deleted_dirs,
        "deleted_files": deleted_files,
        "freed_bytes": freed_bytes,
        "freed_mb": round(freed_bytes / (1024 * 1024), 2),
        "cutoff_date": cutoff_date.isoformat(),
        "errors": errors,
    }

    logger.info(
        "Temizlik tamamlandı: %d klasör, %d dosya silindi (%.1f MB serbest)",
        deleted_dirs,
        deleted_files,
        freed_bytes / (1024 * 1024),
    )

    return result


# ---------------------------------------------------------------------------
# Task: cleanup_expired_cache
# ---------------------------------------------------------------------------


@celery_app.task(
    name="app.tasks.maintenance_tasks.cleanup_expired_cache",
    max_retries=3,
    default_retry_delay=30,
    acks_late=True,
)
def cleanup_expired_cache() -> Dict[str, Any]:
    """
    Redis'teki süresi dolmuş cache girişlerini temizler.

    tile:*, osm:*, scan:progress:* prefix'li anahtarları tarar.
    TTL'i olmayan veya artık gerekli olmayan geçici verileri siler.

    Beat schedule tarafından her gün gece yarısı çağrılır.

    Returns:
        Temizlik sonuç sözlüğü:
        - scanned_keys: Taranan anahtar sayısı
        - deleted_keys: Silinen anahtar sayısı
        - orphaned_progress: Temizlenen progress anahtarı sayısı
    """
    logger.info("Cache temizliği başlıyor")

    r = _get_sync_redis()
    deleted_count = 0
    scanned_count = 0
    orphaned_progress = 0

    # 1. Süresi geçmiş progress anahtarlarını temizle
    # (scan:progress:* — genellikle 1 saat TTL, ama kontrol et)
    try:
        progress_keys = []
        cursor = 0
        while True:
            cursor, keys = r.scan(cursor, match="scan:progress:*", count=100)
            progress_keys.extend(keys)
            scanned_count += len(keys)
            if cursor == 0:
                break

        for key in progress_keys:
            ttl = r.ttl(key)
            if ttl == -1:
                # TTL yok — 1 saat TTL ata veya sil
                try:
                    raw = r.get(key)
                    if raw:
                        data = json.loads(raw)
                        updated_at = data.get("updated_at", "")
                        if updated_at:
                            updated = datetime.fromisoformat(updated_at)
                            age = datetime.now(timezone.utc) - updated.replace(
                                tzinfo=timezone.utc
                            )
                            # 6 saatten eski progress'leri sil
                            if age > timedelta(hours=6):
                                r.delete(key)
                                orphaned_progress += 1
                                deleted_count += 1
                                continue
                    # TTL ata
                    r.expire(key, 3600)
                except Exception:
                    r.delete(key)
                    orphaned_progress += 1
                    deleted_count += 1

    except Exception as exc:
        logger.warning("Progress cache temizleme hatası: %s", exc)

    # 2. TTL'siz tile cache anahtarlarına TTL ekle
    try:
        cursor = 0
        while True:
            cursor, keys = r.scan(cursor, match="tile:*", count=200)
            scanned_count += len(keys)

            for key in keys:
                ttl = r.ttl(key)
                if ttl == -1:
                    # 24 saat TTL ata
                    r.expire(key, 86400)

            if cursor == 0:
                break

    except Exception as exc:
        logger.warning("Tile cache TTL düzeltme hatası: %s", exc)

    # 3. TTL'siz OSM cache anahtarlarına TTL ekle
    try:
        cursor = 0
        while True:
            cursor, keys = r.scan(cursor, match="osm:*", count=200)
            scanned_count += len(keys)

            for key in keys:
                ttl = r.ttl(key)
                if ttl == -1:
                    # 6 saat TTL ata
                    r.expire(key, 21600)

            if cursor == 0:
                break

    except Exception as exc:
        logger.warning("OSM cache TTL düzeltme hatası: %s", exc)

    result = {
        "scanned_keys": scanned_count,
        "deleted_keys": deleted_count,
        "orphaned_progress": orphaned_progress,
        "cleaned_at": datetime.now(timezone.utc).isoformat(),
    }

    logger.info(
        "Cache temizliği tamamlandı: %d anahtar tarandı, %d silindi",
        scanned_count,
        deleted_count,
    )

    return result


# ---------------------------------------------------------------------------
# Task: recalculate_confidence_scores
# ---------------------------------------------------------------------------


async def _rescore_all() -> List[Tuple[float, float]]:
    """Her bulgu için (eski puan, yeni puan). Kayıtlar tek tek kilitlenir; oylama beklemez."""
    from sqlalchemy import select

    from app.db.meta import lock_anomaly
    from app.db.session import AsyncSessionLocal
    from app.models.anomaly import Anomaly

    pairs: List[Tuple[float, float]] = []
    async with AsyncSessionLocal() as session:
        ids = (await session.execute(select(Anomaly.id).where(Anomaly.status != "REJECTED"))).scalars().all()
        await session.rollback()
        for anomaly_id in ids:
            anomaly = await lock_anomaly(session, anomaly_id)
            if anomaly is None:
                await session.rollback()
                continue
            votes = await compute_weighted_votes(str(anomaly_id), session)
            before = float(anomaly.confidence_score or 0.0)
            base = base_confidence(anomaly.meta_data, before)
            community = community_score(votes["total_effective"], votes["confirm_ratio"])
            after = final_confidence(base, community)
            if abs(after - before) > 0.01:
                anomaly.confidence_score = after
            anomaly.meta_data = {
                **(anomaly.meta_data or {}),
                "base_confidence": base,
                "community_score": community,
            }
            pairs.append((before, after))
            await session.commit()
    return pairs


@celery_app.task(
    name="app.tasks.maintenance_tasks.recalculate_confidence_scores",
    max_retries=3,
    default_retry_delay=60,
    acks_late=True,
)
def recalculate_confidence_scores() -> Dict[str, Any]:
    """
    Reddedilmemiş bulguların puanını tabandan yeniden kurar: motorun son ölçümü + topluluk katkısı.

    Oy ucuyla aynı kural kullanılır (services/community.py). Eskiden kaynak ve yöntem sayısına göre
    30'dan başlayan ayrı bir formül vardı; bir kez çalışması bütün kalibre puanları bozardı.

    Returns:
        Güncelleme sonuç sözlüğü:
        - total_anomalies: İşlenen anomali sayısı
        - updated: Güncellenen anomali sayısı
        - avg_score_before: Önceki ortalama skor
        - avg_score_after: Sonraki ortalama skor
    """
    logger.info("Güven skoru yeniden hesaplanıyor")

    updated_count = 0
    total_count = 0
    score_sum_before = 0.0
    score_sum_after = 0.0

    for before, after in _run_async(_rescore_all()):
        total_count += 1
        score_sum_before += before
        score_sum_after += after
        updated_count += abs(after - before) > 0.01

    avg_before = score_sum_before / total_count if total_count else 0.0
    avg_after = score_sum_after / total_count if total_count else 0.0

    result = {
        "total_anomalies": total_count,
        "updated": updated_count,
        "avg_score_before": round(avg_before, 2),
        "avg_score_after": round(avg_after, 2),
        "recalculated_at": datetime.now(timezone.utc).isoformat(),
    }

    logger.info(
        "Skor yeniden hesaplama tamamlandı: %d/%d güncellendi "
        "(ort. skor: %.1f → %.1f)",
        updated_count,
        total_count,
        avg_before,
        avg_after,
    )

    return result


# ---------------------------------------------------------------------------
# Task: generate_weekly_report
# ---------------------------------------------------------------------------


@celery_app.task(
    bind=True,
    name="app.tasks.maintenance_tasks.generate_weekly_report",
    max_retries=2,
    default_retry_delay=120,
    acks_late=True,
)
def generate_weekly_report(self) -> Dict[str, Any]:
    """
    Haftalık aktivite raporu oluşturur.

    Son 7 günün tarama, anomali ve doğrulama istatistiklerini toplar.
    Beat schedule tarafından her Pazartesi 03:00 UTC'de çağrılır.

    Returns:
        Haftalık rapor sözlüğü:
        - period: Raporun kapsadığı tarih aralığı
        - scans: Tarama istatistikleri
        - anomalies: Anomali istatistikleri
        - verifications: Doğrulama istatistikleri
        - top_regions: En aktif bölgeler
    """
    logger.info("Haftalık rapor oluşturuluyor")

    engine = _get_sync_engine()
    now = datetime.now(timezone.utc)
    week_ago = now - timedelta(days=7)

    report: Dict[str, Any] = {
        "period": {
            "from": week_ago.isoformat(),
            "to": now.isoformat(),
        },
        "generated_at": now.isoformat(),
        "scans": {},
        "anomalies": {},
        "verifications": {},
        "top_regions": [],
    }

    try:
        from sqlalchemy import text

        with engine.connect() as conn:
            # --- Tarama istatistikleri ---
            scan_stats = conn.execute(
                text("""
                    SELECT
                        COUNT(*) AS total,
                        COUNT(*) FILTER (WHERE status = 'COMPLETED') AS completed,
                        COUNT(*) FILTER (WHERE status = 'FAILED') AS failed,
                        COALESCE(SUM(anomaly_count), 0) AS total_anomalies_found,
                        COALESCE(AVG(
                            EXTRACT(EPOCH FROM (completed_at - started_at))
                        ), 0) AS avg_duration_sec
                    FROM scan_jobs
                    WHERE started_at >= :since
                """),
                {"since": week_ago},
            ).fetchone()

            if scan_stats:
                report["scans"] = {
                    "total": scan_stats[0],
                    "completed": scan_stats[1],
                    "failed": scan_stats[2],
                    "anomalies_found": scan_stats[3],
                    "avg_duration_sec": round(float(scan_stats[4] or 0), 1),
                }

            # --- Anomali istatistikleri ---
            anomaly_stats = conn.execute(
                text("""
                    SELECT
                        COUNT(*) AS total_new,
                        COUNT(*) FILTER (WHERE category = 'GHOST_BUILDING') AS ghost,
                        COUNT(*) FILTER (WHERE category = 'HIDDEN_STRUCTURE') AS hidden,
                        COUNT(*) FILTER (WHERE category = 'CENSORED_AREA') AS censored,
                        COUNT(*) FILTER (WHERE category = 'IMAGE_DISCREPANCY') AS discrepancy,
                        COALESCE(AVG(confidence_score), 0) AS avg_confidence,
                        COUNT(*) FILTER (WHERE confidence_score >= 85.0) AS high_confidence
                    FROM anomalies
                    WHERE created_at >= :since
                """),
                {"since": week_ago},
            ).fetchone()

            if anomaly_stats:
                report["anomalies"] = {
                    "total_new": anomaly_stats[0],
                    "by_category": {
                        "ghost_building": anomaly_stats[1],
                        "hidden_structure": anomaly_stats[2],
                        "censored_area": anomaly_stats[3],
                        "image_discrepancy": anomaly_stats[4],
                    },
                    "avg_confidence": round(float(anomaly_stats[5] or 0), 1),
                    "high_confidence_count": anomaly_stats[6],
                }

            # --- Doğrulama istatistikleri ---
            verify_stats = conn.execute(
                text("""
                    SELECT
                        COUNT(*) AS total,
                        COUNT(*) FILTER (WHERE vote = 'CONFIRM') AS confirms,
                        COUNT(*) FILTER (WHERE vote = 'DENY') AS denies,
                        COUNT(*) FILTER (WHERE vote = 'UNCERTAIN') AS uncertain
                    FROM verifications
                    WHERE created_at >= :since
                """),
                {"since": week_ago},
            ).fetchone()

            if verify_stats:
                report["verifications"] = {
                    "total": verify_stats[0],
                    "confirms": verify_stats[1],
                    "denies": verify_stats[2],
                    "uncertain": verify_stats[3],
                }

            # --- En aktif bölgeler (top 5) ---
            top_regions = conn.execute(
                text("""
                    SELECT
                        ROUND(CAST(lat AS numeric), 2) AS region_lat,
                        ROUND(CAST(lng AS numeric), 2) AS region_lng,
                        COUNT(*) AS anomaly_count,
                        ROUND(CAST(AVG(confidence_score) AS numeric), 1) AS avg_score
                    FROM anomalies
                    WHERE created_at >= :since
                    GROUP BY region_lat, region_lng
                    ORDER BY anomaly_count DESC
                    LIMIT 5
                """),
                {"since": week_ago},
            ).fetchall()

            report["top_regions"] = [
                {
                    "lat": float(row[0]),
                    "lng": float(row[1]),
                    "anomaly_count": row[2],
                    "avg_confidence": float(row[3]),
                }
                for row in top_regions
            ]

    except Exception as exc:
        # Hatalı rapor Redis'e yazılmaz: eskiden sıfırlarla dolu bir "rapor" kaydediliyor, görev de
        # başarılı görünüyordu.
        logger.error("Haftalık rapor oluşturma hatası: %s", exc)
        raise self.retry(exc=exc) from exc

    finally:
        engine.dispose()

    # Raporu Redis'e kaydet (30 gün TTL)
    try:
        r = _get_sync_redis()
        report_key = f"report:weekly:{now.strftime('%Y-%W')}"
        r.set(
            report_key,
            json.dumps(report, ensure_ascii=False, default=str),
            ex=30 * 86400,  # 30 gün
        )
        logger.info("Haftalık rapor kaydedildi: %s", report_key)
    except Exception as exc:
        logger.warning("Rapor Redis'e kaydedilemedi: %s", exc)

    logger.info(
        "Haftalık rapor tamamlandı: %d tarama, %d yeni anomali, %d doğrulama",
        report.get("scans", {}).get("total", 0),
        report.get("anomalies", {}).get("total_new", 0),
        report.get("verifications", {}).get("total", 0),
    )

    return report
