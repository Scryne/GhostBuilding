"""
sensitive_log_filter.py — Hassas bilgileri log'lardan filtreleyen handler.

API key'ler, şifreler, token'lar ve diğer hassas verilerin
günlük kayıtlarına düşmesini engeller.

Kullanım:
    import logging
    from app.utils.sensitive_log_filter import SensitiveDataFilter

    logger = logging.getLogger()
    logger.addFilter(SensitiveDataFilter())
"""

from __future__ import annotations

import logging

from app.utils.redaction import SENSITIVE_PATTERNS, redact, redact_deep


class SensitiveDataFilter(logging.Filter):
    """
    Log mesajlarından hassas verileri maskeleyen filter.

    Maskelenen veri tipleri:
    - API key'ler (Google, Bing, Sentinel Hub, OpenAI, vb.)
    - JWT token'lar
    - Şifreler
    - Database connection string'lerindeki şifreler
    - Redis URL'lerindeki şifreler
    """

    PATTERNS = SENSITIVE_PATTERNS

    def filter(self, record: logging.LogRecord) -> bool:
        """
        Log kaydındaki hassas verileri maskeler.

        Returns:
            Her zaman True — kayıt düşürülmez, sadece maskelenir.
        """
        if record.msg and isinstance(record.msg, str):
            record.msg = self._redact(record.msg)

        if record.args:
            if isinstance(record.args, dict):
                record.args = redact_deep(record.args)
            elif isinstance(record.args, tuple):
                record.args = redact_deep(record.args)

        return True

    def _redact(self, text: str) -> str:
        """Metindeki hassas verileri maskeler."""
        return redact(text)
