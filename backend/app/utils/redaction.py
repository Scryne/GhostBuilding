"""
redaction.py — Log ve hata metinlerinden sır ayıklama kuralları (tek tanım).

Kurallar eskiden iki dosyada kopyaydı ve ikisinde de uydu kaynağının adres içindeki anahtarı
(``?key=…``) yoktu: MapTiler'a giden başarısız bir istek anahtarı log'a yazıyordu.
"""

from __future__ import annotations

import re
from typing import Any

SENSITIVE_PATTERNS: list[tuple[re.Pattern[str], str]] = [
    # URL'lerdeki kullanıcı:parola (şifre alanı kuralından önce: parolanın içinde "secret=" olabilir)
    (
        re.compile(r"\b([a-z][a-z0-9]*)(\+\w+)?://([^:/\s@]*):([^@\s]+)@", re.IGNORECASE),
        r"\1\2://\3:***REDACTED***@",
    ),
    # Sorgu dizesindeki anahtar ve token'lar
    (
        re.compile(
            r"((?:^|[?&\s])(?:key|api_?key|apikey|token|access_token|refresh_token|signature|sig)=)[^&\s\"'<>)]+",
            re.IGNORECASE,
        ),
        r"\1***REDACTED***",
    ),
    # Ortam değişkeni adıyla yazılmış anahtarlar
    (
        re.compile(
            r"(GOOGLE_MAPS_API_KEY|MAPBOX_API_KEY|MAPTILER_API_KEY|OPENAI_API_KEY|"
            r"SENTINEL_HUB_CLIENT_ID|SENTINEL_HUB_CLIENT_SECRET|"
            r"MINIO_ACCESS_KEY|MINIO_SECRET_KEY|SMTP_PASSWORD|SECRET_KEY)"
            r"\s*[=:]\s*\S+",
            re.IGNORECASE,
        ),
        r"\1=***REDACTED***",
    ),
    # Değerinden tanınan anahtarlar
    (
        re.compile(
            r"(AIza[A-Za-z0-9_-]{35})|(sk-[A-Za-z0-9]{20,})|(key-[A-Za-z0-9]{20,})",
            re.IGNORECASE,
        ),
        "***API_KEY_REDACTED***",
    ),
    (re.compile(r"(eyJ[A-Za-z0-9_-]+\.eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)"), "***JWT_REDACTED***"),
    (re.compile(r"(Bearer\s+)\S+", re.IGNORECASE), r"\1***TOKEN_REDACTED***"),
    (re.compile(r"(password|passwd|pwd|secret)\s*[=:]\s*\S+", re.IGNORECASE), r"\1=***REDACTED***"),
]


def redact(text: str) -> str:
    """Metindeki sırları maskeler."""
    for pattern, replacement in SENSITIVE_PATTERNS:
        text = pattern.sub(replacement, text)
    return text


def redact_deep(value: Any) -> Any:
    """Sözlük, liste ve demetlerin içindeki metinleri de maskeler; istisna metne çevrilir."""
    if isinstance(value, str):
        return redact(value)
    if isinstance(value, dict):
        return {k: redact_deep(v) for k, v in value.items()}
    if isinstance(value, (list, tuple, set)):
        return type(value)(redact_deep(v) for v in value)
    if isinstance(value, BaseException):
        return redact(f"{type(value).__name__}: {value}")
    return value
