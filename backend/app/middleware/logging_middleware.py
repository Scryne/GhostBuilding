"""
logging_middleware.py — Request/Response Logging Middleware.

Her HTTP isteğinde:
- Benzersiz request_id oluşturur (veya X-Request-ID header'ından alır)
- user_id'yi JWT token'dan çıkarır
- İstek ve yanıt bilgilerini structlog ile loglar
- Tüm context'i structlog contextvars'a bağlar (downstream logger'lar otomatik görür)

Kullanım:
    app.add_middleware(RequestLoggingMiddleware)
"""

from __future__ import annotations

import re
import time
import uuid
from typing import Optional

import jwt
import sentry_sdk
import structlog
from starlette.middleware.base import BaseHTTPMiddleware, RequestResponseEndpoint
from starlette.requests import Request
from starlette.responses import JSONResponse, Response

from app.middleware.rate_limiter import _resolve_client_ip
from app.utils.logger import get_logger
from app.utils.redaction import redact

logger = get_logger(__name__)


_REQUEST_ID = re.compile(r"^[A-Za-z0-9._-]{1,64}$")


def _request_id(request: Request) -> str:
    """Gelen X-Request-ID yalnız güvenli biçimdeyse kullanılır.

    Değer hem log satırına hem yanıt başlığına yazılıyor; süzülmezse istemci log'a satır ya da
    sınırsız uzunlukta metin sokabilir.
    """
    given = request.headers.get("x-request-id", "")
    return given if _REQUEST_ID.match(given) else str(uuid.uuid4())


def _extract_user_id(request: Request) -> Optional[str]:
    """
    Token'daki kullanıcı kimliği, yalnız log bağlamı için (imza doğrulanmaz, yetki vermez).
    UUID biçiminde değilse yok sayılır: doğrulanmamış metin log'a girmesin.
    """
    auth_header = request.headers.get("authorization", "")
    if not auth_header.startswith("Bearer "):
        return None
    try:
        payload = jwt.decode(auth_header[7:], options={"verify_signature": False})
        return str(uuid.UUID(str(payload.get("sub"))))
    except (jwt.PyJWTError, ValueError):
        return None


class RequestLoggingMiddleware(BaseHTTPMiddleware):
    """
    Her HTTP isteğini ve yanıtını structlog ile loglar.

    Bağlam bilgileri:
    - request_id: Benzersiz istek tanımlayıcı
    - user_id: JWT token'dan çıkarılan kullanıcı kimliği
    - method, path, status_code, duration_ms
    """

    async def dispatch(
        self, request: Request, call_next: RequestResponseEndpoint
    ) -> Response:
        # Request ID: header'dan al veya yeni oluştur
        request_id = _request_id(request)

        # User ID: JWT'den çıkar
        user_id = _extract_user_id(request) or "anonymous"

        # structlog context'e bağla — bu isteğin tüm loglarında görünür
        structlog.contextvars.clear_contextvars()
        structlog.contextvars.bind_contextvars(
            request_id=request_id,
            user_id=user_id,
        )

        # Başlangıç zamanı
        start_time = time.perf_counter()

        # İsteği logla
        logger.info(
            "request_started",
            method=request.method,
            path=str(request.url.path),
            query=redact(request.url.query) if request.url.query else None,
            client_ip=_resolve_client_ip(request),
        )

        try:
            response = await call_next(request)
        except Exception as exc:
            duration_ms = round((time.perf_counter() - start_time) * 1000, 2)
            logger.error(
                "request_failed",
                method=request.method,
                path=str(request.url.path),
                duration_ms=duration_ms,
                error=str(exc),
                exc_info=True,
            )
            # Yanıt burada üretilir: en dıştaki hata yakalayıcı CORS'un dışındadır, tarayıcı oradan
            # dönen 500'ü okuyamaz ve ön yüz "sunucuya ulaşılamadı" derdi.
            sentry_sdk.capture_exception(exc)
            return JSONResponse(
                status_code=500,
                content={
                    "detail": {
                        "error": "internal_error",
                        "message": "Beklenmeyen bir sunucu hatası oluştu. Lütfen biraz sonra yeniden deneyin.",
                        "request_id": request_id,
                    }
                },
                headers={"X-Request-ID": request_id},
            )

        # Süre hesapla
        duration_ms = round((time.perf_counter() - start_time) * 1000, 2)

        # Yanıtı logla
        log_method = logger.warning if response.status_code >= 400 else logger.info
        log_method(
            "request_completed",
            method=request.method,
            path=str(request.url.path),
            status_code=response.status_code,
            duration_ms=duration_ms,
        )

        # Response header'a request_id ekle
        response.headers["X-Request-ID"] = request_id

        return response
