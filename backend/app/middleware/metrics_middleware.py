"""
metrics_middleware.py — Prometheus HTTP Metrics Middleware.

Her HTTP isteği için otomatik olarak:
- http_requests_total counter
- http_request_duration_seconds histogram
- http_requests_in_progress gauge
metriklerini günceller.

Kullanım:
    app.add_middleware(PrometheusMiddleware)
"""

from __future__ import annotations

import time

from starlette.middleware.base import BaseHTTPMiddleware, RequestResponseEndpoint
from starlette.requests import Request
from starlette.responses import Response

from app.utils.metrics import (
    http_requests_total,
    http_request_duration_seconds,
    http_requests_in_progress,
)


def _endpoint_label(request: Request) -> str:
    """
    Metrik etiketi: eşleşen rotanın kalıbı (``/api/v1/anomalies/{anomaly_id}``).

    Rotayla eşleşmeyen her adres tek etikete iner; yoksa rastgele adres deneyen bir tarayıcı
    her deneme için kalıcı bir zaman serisi açar ve belleği doldurur.
    """
    scope = request.scope
    if "endpoint" not in scope:
        return "unmatched"
    path = request.url.path
    if path.startswith("/media/"):
        return "/media/anomaly_images/{file}"
    for name, value in (scope.get("path_params") or {}).items():
        path = path.replace(f"/{value}", f"/{{{name}}}", 1)
    return path


class PrometheusMiddleware(BaseHTTPMiddleware):
    """Her HTTP isteği için Prometheus metriklerini otomatik toplar."""

    async def dispatch(
        self, request: Request, call_next: RequestResponseEndpoint
    ) -> Response:
        # /metrics endpoint'i metriklerden hariç tut
        if request.url.path == "/metrics":
            return await call_next(request)

        method = request.method
        status_code = "500"
        start_time = time.perf_counter()
        http_requests_in_progress.labels(method=method).inc()
        try:
            response = await call_next(request)
            status_code = str(response.status_code)
            return response
        finally:
            # Rota ancak istek işlendikten sonra bellidir; istemci koparsa da sayaç geri iner.
            endpoint = _endpoint_label(request)
            http_requests_in_progress.labels(method=method).dec()
            http_requests_total.labels(method=method, endpoint=endpoint, status_code=status_code).inc()
            http_request_duration_seconds.labels(method=method, endpoint=endpoint).observe(
                time.perf_counter() - start_time
            )
