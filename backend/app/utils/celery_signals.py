"""
celery_signals.py — Celery görev yaşam döngüsünden Prometheus ölçümleri.

``celery_app.py`` içe aktardığında dinleyiciler kaydolur. İşçi süreçleri çatallandığı için sayaçlar
çocuk süreçlerde birikir: ``PROMETHEUS_MULTIPROC_DIR`` tanımlıysa ana süreç hepsini toplayıp
``WORKER_METRICS_PORT`` üzerinden yayınlar. Port 0 ise yayın kapalıdır.
"""

from __future__ import annotations

import logging
import os
import time
from typing import Any

from celery.signals import task_postrun, task_prerun, worker_init, worker_process_shutdown

from app.config import settings
from app.utils.metrics import (
    active_scans,
    anomaly_scan_duration_seconds,
    celery_task_duration_seconds,
    celery_task_total,
)

logger = logging.getLogger(__name__)

SCAN_TASK = "app.tasks.scan_tasks.scan_coordinate"
# Görevin gerçek sonucu. Eskiden her bitiş "success" sayılıyordu, hata alarmı hiç çalmazdı.
STATE_LABELS = {"SUCCESS": "success", "FAILURE": "failure", "RETRY": "retry"}

_started: dict[str, float] = {}


@task_prerun.connect
def on_task_prerun(task_id: str = "", task: Any = None, **_: Any) -> None:
    _started[task_id] = time.perf_counter()
    if getattr(task, "name", "") == SCAN_TASK:
        active_scans.inc()


@task_postrun.connect
def on_task_postrun(task_id: str = "", task: Any = None, state: str = "", **_: Any) -> None:
    name = getattr(task, "name", "unknown")
    status = STATE_LABELS.get(state, "failure")
    celery_task_total.labels(task_name=name, status=status).inc()

    started = _started.pop(task_id, None)
    if started is None:
        return
    duration = time.perf_counter() - started
    celery_task_duration_seconds.labels(task_name=name).observe(duration)
    if name == SCAN_TASK:
        active_scans.dec()
        if status == "success":
            anomaly_scan_duration_seconds.labels(scan_type="coordinate").observe(duration)


@worker_init.connect
def start_metrics_server(**_: Any) -> None:
    if not (settings.ENABLE_PROMETHEUS and settings.WORKER_METRICS_PORT):
        return
    from prometheus_client import REGISTRY, CollectorRegistry, start_http_server
    from prometheus_client.multiprocess import MultiProcessCollector

    registry = REGISTRY
    if os.environ.get("PROMETHEUS_MULTIPROC_DIR"):
        registry = CollectorRegistry()
        MultiProcessCollector(registry)
    try:
        start_http_server(settings.WORKER_METRICS_PORT, registry=registry)
    except OSError as exc:  # port dolu: ölçüm yayınlanmaz ama işçi çalışmaya devam eder
        logger.warning("İşçi ölçümleri yayınlanamadı (port %s): %s", settings.WORKER_METRICS_PORT, exc)


@worker_process_shutdown.connect
def forget_dead_process(pid: Any = None, **_: Any) -> None:
    if os.environ.get("PROMETHEUS_MULTIPROC_DIR"):
        from prometheus_client.multiprocess import mark_process_dead

        mark_process_dead(pid or os.getpid())
