from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, APIRouter
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

# Import configs and DB settings
from app.config import settings
from app.services import email_service
from app.db.session import engine
from app.routers import map_routes, anomalies, auth, places, verifications
from app.routers import health as health_router

# Structured logging (replaces stdlib logging)
from app.utils.logger import configure_logging, get_logger

# Monitoring & Observability
from app.utils.sentry import init_sentry
from app.utils.metrics import metrics_endpoint, set_app_info
from app.utils.redis_client import close_shared_redis, get_shared_redis

# Security middleware
from app.middleware.rate_limiter import RateLimitMiddleware
from app.middleware.security_headers import SecurityHeadersMiddleware

# Observability middleware
from app.middleware.logging_middleware import RequestLoggingMiddleware
from app.middleware.metrics_middleware import PrometheusMiddleware

# ─── Configure structured logging BEFORE anything else ───────────────────────
configure_logging(
    environment=settings.ENVIRONMENT,
    log_level="DEBUG" if settings.DEBUG else "INFO",
)
logger = get_logger(__name__)

# ─── Initialize Sentry error tracking ────────────────────────────────────────
init_sentry()

@asynccontextmanager
async def lifespan(app: FastAPI):
    """
    Startup and Shutdown events for FastAPI lifecycle.
    """
    # ====== STARTUP ====== #
    logger.info(
        "app_starting",
        app_name=settings.APP_NAME,
        environment=settings.ENVIRONMENT,
        version=settings.VERSION,
    )

    # E-posta durumu: kapalıysa açıkça söyle (uygulama yine çalışır)
    if email_service.email_enabled():
        logger.info("email_enabled", security=email_service.email_status()["security"])
        if not (settings.SMTP_FROM or settings.SMTP_USERNAME):
            logger.error("email_sender_missing", reason="SMTP_FROM ya da SMTP_USERNAME tanımlı değil")
        if settings.ENVIRONMENT == "production" and "localhost" in settings.FRONTEND_URL:
            logger.warning("email_links_point_to_localhost", reason="FRONTEND_URL canlı ön yüz adresi olmalı")
    else:
        logger.warning("email_disabled", reason=email_service.EMAIL_DISABLED_MESSAGE)

    # Set Prometheus app info
    set_app_info(version=settings.VERSION, environment=settings.ENVIRONMENT)

    if settings.is_production and settings.ENABLE_PROMETHEUS and not settings.METRICS_TOKEN:
        logger.warning("metrics_open", reason="METRICS_TOKEN yok: /metrics dış ağa açıksa herkes okur")
    if settings.is_production and "*" in settings.ALLOWED_ORIGINS:
        logger.warning("cors_open", reason="ALLOWED_ORIGINS ön yüz adresiyle sınırlanmalı")

    try:
        await get_shared_redis().ping()
        logger.info("redis_connected")
    except Exception as e:
        # Uygulama yine açılır: hız sınırı ve token iptali geçici olarak devre dışı kalır, /health söyler.
        logger.error("redis_connection_failed", error=str(e))

    # Yield control to the application
    yield

    # ====== SHUTDOWN ====== #
    logger.info("app_shutting_down")

    # Close Redis Connection
    await close_shared_redis()
    logger.info("redis_disconnected")

    # Dispose SQLAlchemy Async Engine
    logger.info("db_pool_disposing")
    await engine.dispose()
    logger.info("app_shutdown_complete")

# Create FastAPI application instance with custom branding
app = FastAPI(
    title=settings.APP_NAME,
    version=settings.VERSION,
    description="OSINT platform designed to identify and highlight geographical discrepancies between various maps providers.",
    lifespan=lifespan,
    # OWASP A05: Disable debug docs in production
    docs_url="/docs" if settings.DEBUG else None,
    redoc_url="/redoc" if settings.DEBUG else None,
    openapi_tags=[
        {"name": "system", "description": "System health and status endpoints."},
        {"name": "auth", "description": "Authentication, authorization and user management."},
        {"name": "maps", "description": "Map intel operations and OSINT analytics."},
        {"name": "anomalies", "description": "Anomaly detection, scanning, comparison and statistics."},
        {"name": "verifications", "description": "Community verification voting and trust scoring."},
        {"name": "places", "description": "Community opinion on mysterious places."},
    ]
)

# ═══════════════════════════════════════════════════════════════════════════
# Middleware Stack (reverse order — last added = first executed)
# ═══════════════════════════════════════════════════════════════════════════

# 1. Rate Limiting Middleware (en içte: 429 da güvenlik başlıklarını alır)
app.add_middleware(RateLimitMiddleware)

# 2. Security Headers Middleware
app.add_middleware(SecurityHeadersMiddleware)

# 3. Request Logging Middleware (structlog — request_id, user_id binding)
app.add_middleware(RequestLoggingMiddleware)

# 4. Prometheus Metrics Middleware
app.add_middleware(PrometheusMiddleware)

# 5. CORS Middleware: en son eklenir, yani en dışta çalışır. Böylece hız sınırının
#    429 yanıtı ve tarayıcının ön uçuş (OPTIONS) isteği de CORS başlığını taşır;
#    aksi hâlde tarayıcı 429'u okuyamaz ve ön yüz "sunucuya ulaşılamadı" der.
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.ALLOWED_ORIGINS,
    # Kimlik Authorization başlığıyla taşınır, çerezle değil. Herhangi bir kökene çerezli istek izni verilmez.
    allow_credentials="*" not in settings.ALLOWED_ORIGINS,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type", "X-Request-ID"],
    expose_headers=["X-RateLimit-Limit", "X-RateLimit-Remaining", "X-RateLimit-Reset", "Retry-After", "X-Request-ID"],
)

# ═══════════════════════════════════════════════════════════════════════════
# Prometheus /metrics endpoint (outside API versioning)
# ═══════════════════════════════════════════════════════════════════════════
app.add_route("/metrics", metrics_endpoint, methods=["GET"])

# Main API Version 1 Router
api_v1_router = APIRouter(prefix="/api/v1")

# Include nested domain routers to v1 Router
api_v1_router.include_router(health_router.router, tags=["system"])
api_v1_router.include_router(auth.router, prefix="/auth", tags=["auth"])
api_v1_router.include_router(map_routes.router, prefix="/maps", tags=["maps"])
api_v1_router.include_router(anomalies.router, prefix="/anomalies", tags=["anomalies"])
api_v1_router.include_router(verifications.router, prefix="/anomalies", tags=["verifications"])
api_v1_router.include_router(places.router, prefix="/places", tags=["places"])

# Finalize the inclusion into the main app object
app.include_router(api_v1_router)

# Anomali kanıt görselleri (motorun kaydettiği sağlayıcı karoları). Yalnız bu alt klasör
# açılır; STORAGE_ROOT'un geri kalanı (önbellek, ara çıktılar) servis edilmez.
ANOMALY_MEDIA_DIR = Path(settings.STORAGE_ROOT) / "anomaly_images"
ANOMALY_MEDIA_DIR.mkdir(parents=True, exist_ok=True)
app.mount("/media/anomaly_images", StaticFiles(directory=ANOMALY_MEDIA_DIR), name="anomaly-media")

@app.get("/", include_in_schema=False)
def read_root():
    return {"message": f"Welcome to {settings.APP_NAME} API. Please navigate to /docs for OpenAPI specifications."}
