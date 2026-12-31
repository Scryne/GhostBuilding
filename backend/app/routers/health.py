"""
health.py — GhostBuilding Health Check Router.

Detaylı sistem sağlık kontrolü:
- Database bağlantısı
- Redis bağlantısı
- Celery worker durumu
- Uygulama sürümü ve uptime

Kullanım:
    GET /api/v1/health → Detaylı sağlık raporu
    GET /health → Basit liveness check
"""

from __future__ import annotations

import asyncio
import time
from typing import Any

from fastapi import APIRouter, Depends, Response, status
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import settings
from app.db.session import get_db
from app.services import email_service
from app.utils.logger import get_logger
from app.utils.redis_client import get_shared_redis

logger = get_logger(__name__)

router = APIRouter()

# Uygulama başlangıç zamanı
_app_start_time: float = time.time()


async def _check_database(db: AsyncSession) -> dict[str, Any]:
    """PostgreSQL bağlantı kontrolü. Hata ayrıntısı yalnız log'a yazılır (bağlantı adresi taşıyabilir)."""
    start = time.perf_counter()
    try:
        await asyncio.wait_for(db.execute(text("SELECT 1")), timeout=5)
        return {"status": "connected", "latency_ms": round((time.perf_counter() - start) * 1000, 2)}
    except Exception as e:
        logger.error("health_check_db_failed", error=str(e))
        return {"status": "disconnected", "error": type(e).__name__}


async def _check_redis() -> dict[str, Any]:
    """Redis bağlantı kontrolü."""
    start = time.perf_counter()
    try:
        await get_shared_redis().ping()
        return {"status": "connected", "latency_ms": round((time.perf_counter() - start) * 1000, 2)}
    except Exception as e:
        logger.error("health_check_redis_failed", error=str(e))
        return {"status": "disconnected", "error": type(e).__name__}


# İşçi yoklaması kuyruğa yayın yapıp 1,5 sn yanıt bekler. Uç hız sınırından muaf olduğu için
# sonuç kısa süre saklanır; peş peşe gelen istekler yeni yoklama başlatmaz.
CELERY_CHECK_TTL_SECONDS = 15.0
_celery_cache: tuple[float, dict[str, Any]] | None = None
_celery_lock = asyncio.Lock()


def _ping_workers() -> dict[str, Any]:
    from app.tasks.celery_app import celery_app

    workers = celery_app.control.inspect(timeout=1.5).ping() or {}
    return {"status": "running" if workers else "no_workers", "workers": len(workers)}


async def _check_celery() -> dict[str, Any]:
    """Celery worker durumunu kontrol eder (engelleyen çağrı ayrı iş parçacığında)."""
    global _celery_cache
    async with _celery_lock:
        if _celery_cache and time.monotonic() - _celery_cache[0] < CELERY_CHECK_TTL_SECONDS:
            return _celery_cache[1]
        try:
            result = await asyncio.wait_for(asyncio.to_thread(_ping_workers), timeout=5)
        except Exception as e:
            logger.error("health_check_celery_failed", error=str(e))
            result = {"status": "error", "error": type(e).__name__}
        _celery_cache = (time.monotonic(), result)
        return result


@router.get("/health", tags=["system"])
async def detailed_health_check(db: AsyncSession = Depends(get_db)) -> dict[str, Any]:
    """
    Detaylı sistem sağlık kontrolü.

    Returns:
        {
            "status": "healthy" | "degraded" | "unhealthy",
            "database": "connected" | "disconnected",
            "redis": "connected" | "disconnected",
            "celery": "running" | "no_workers" | "error",
            "version": "0.1.0",
            "environment": "dev",
            "uptime_seconds": 3600
        }
    """
    db_status, redis_status, celery_status = await asyncio.gather(
        _check_database(db), _check_redis(), _check_celery()
    )

    uptime_seconds = round(time.time() - _app_start_time, 2)

    # Genel durum belirleme
    checks = {
        "database": db_status["status"],
        "redis": redis_status["status"],
        "celery": celery_status["status"],
    }

    if all(v in ("connected", "running") for v in checks.values()):
        overall = "healthy"
    elif checks["database"] == "disconnected":
        overall = "unhealthy"
    else:
        overall = "degraded"

    response = {
        "status": overall,
        "database": db_status["status"],
        "redis": redis_status["status"],
        "celery": celery_status["status"],
        # İsteğe bağlı bileşen: kapalı olması genel durumu düşürmez, ama gizlenmez de
        "email": email_service.email_status()["status"],
        "version": settings.VERSION,
        "environment": settings.ENVIRONMENT,
        "uptime_seconds": uptime_seconds,
        "details": {
            "database": db_status,
            "redis": redis_status,
            "celery": celery_status,
            "email": email_service.email_status(),
        },
    }

    log_method = logger.info if overall == "healthy" else logger.warning
    log_method("health_check", **{k: v for k, v in response.items() if k != "details"})

    return response


@router.get("/health/liveness", tags=["system"])
async def liveness_check() -> dict[str, str]:
    """Basit liveness check — K8s/Docker için."""
    return {"status": "alive"}


@router.get("/health/readiness", tags=["system"])
async def readiness_check(response: Response, db: AsyncSession = Depends(get_db)) -> dict[str, str]:
    """Readiness check — DB bağlantısı doğrular. Hazır değilken 503: yük dengeleyici durum koduna bakar."""
    db_check = await _check_database(db)
    if db_check["status"] == "connected":
        return {"status": "ready"}
    response.status_code = status.HTTP_503_SERVICE_UNAVAILABLE
    return {"status": "not_ready", "reason": "database_disconnected"}
