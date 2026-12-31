"""
logger.py — GhostBuilding Structured Logging Sistemi.

structlog ile JSON (production) ve renkli konsol (development) çıktısı üretir.
Her log kaydında: timestamp, level, service, request_id, user_id bulunur.

Kullanım:
    from app.utils.logger import get_logger
    logger = get_logger(__name__)
    logger.info("scan_started", lat=41.01, lon=28.97)
"""

from __future__ import annotations

import logging
import sys
from typing import Any

import structlog

from app.utils.redaction import redact_deep


# ─── Hassas Veri Maskeleme Processor ─────────────────────────────────────────


def sensitive_data_masker(
    logger: Any, method_name: str, event_dict: dict[str, Any]
) -> dict[str, Any]:
    """structlog processor: log event dict içindeki hassas verileri maskeler."""
    for key, value in event_dict.items():
        # exc_info ve LogRecord biçimleyiciye aittir; metne çevrilmiş halleri "exception" alanında maskelenir.
        if key in ("exc_info", "_record", "_from_structlog"):
            continue
        event_dict[key] = redact_deep(value)
    return event_dict


# ─── Service Context Processor ───────────────────────────────────────────────

def add_service_context(
    logger: Any, method_name: str, event_dict: dict[str, Any]
) -> dict[str, Any]:
    """Her log kaydına service adı ekler."""
    event_dict.setdefault("service", "ghostbuilding")
    return event_dict


# ─── structlog Konfigürasyonu ─────────────────────────────────────────────────

def configure_logging(*, environment: str = "dev", log_level: str = "INFO") -> None:
    """
    structlog ve stdlib logging altyapısını yapılandırır.

    Args:
        environment: "dev" veya "production"
        log_level: Log seviyesi (DEBUG, INFO, WARNING, ERROR, CRITICAL)
    """
    is_production = environment.lower() in ("production", "prod", "staging")

    # Timestamp formatı
    timestamper = structlog.processors.TimeStamper(fmt="iso")

    # Shared processors — hem structlog hem stdlib tarafından kullanılır
    shared_processors: list[structlog.types.Processor] = [
        structlog.contextvars.merge_contextvars,
        structlog.stdlib.add_log_level,
        structlog.stdlib.add_logger_name,
        structlog.stdlib.PositionalArgumentsFormatter(),
        add_service_context,
        timestamper,
        structlog.processors.StackInfoRenderer(),
        structlog.processors.UnicodeDecoder(),
    ]

    if is_production:
        # Production: JSON çıktısı
        renderer = structlog.processors.JSONRenderer()
    else:
        # Development: Renkli konsol çıktısı
        renderer = structlog.dev.ConsoleRenderer(
            colors=True, exception_formatter=structlog.dev.plain_traceback
        )

    structlog.configure(
        processors=[
            *shared_processors,
            structlog.stdlib.ProcessorFormatter.wrap_for_formatter,
        ],
        logger_factory=structlog.stdlib.LoggerFactory(),
        wrapper_class=structlog.stdlib.BoundLogger,
        cache_logger_on_first_use=True,
    )

    # stdlib kayıtları (motor, httpx, uvicorn, Celery) da aynı zincirden geçer. Maske en sonda, istisna
    # metne çevrildikten sonra çalışır: eskiden yalnız structlog kayıtlarını, izleme metnini hiç görmüyordu.
    formatter = structlog.stdlib.ProcessorFormatter(
        foreign_pre_chain=shared_processors,
        processors=[
            structlog.stdlib.ProcessorFormatter.remove_processors_meta,
            structlog.processors.format_exc_info,
            sensitive_data_masker,
            renderer,
        ],
    )

    root_logger = logging.getLogger()
    root_logger.handlers.clear()

    handler = logging.StreamHandler(sys.stdout)
    handler.setFormatter(formatter)
    root_logger.addHandler(handler)
    root_logger.setLevel(getattr(logging, log_level.upper(), logging.INFO))

    # Gürültücü kütüphaneleri sustur
    # httpx her isteği tam adresiyle INFO'ya yazar: adreste sağlayıcı anahtarı olabilir.
    for noisy in ("uvicorn.access", "uvicorn.error", "sqlalchemy.engine", "httpx", "httpcore"):
        logging.getLogger(noisy).setLevel(logging.WARNING)


def get_logger(name: str | None = None) -> structlog.stdlib.BoundLogger:
    """
    Bağlamsal (context-bound) structlog logger döndürür.

    Kullanım:
        logger = get_logger(__name__)
        logger.info("event_name", key="value")
    """
    return structlog.get_logger(name)
