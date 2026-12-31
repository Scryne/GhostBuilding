"""async_bridge.py — Celery görevinden (senkron) async servis çağırma."""

from __future__ import annotations

import asyncio
from collections.abc import Coroutine
from typing import Any, Optional, TypeVar

T = TypeVar("T")

_loop: Optional[asyncio.AbstractEventLoop] = None


def run_async(coro: Coroutine[Any, Any, T]) -> T:
    """
    Coroutine'i işçi sürecinin kalıcı olay döngüsünde çalıştırır.

    Döngü süreç boyunca aynıdır: veritabanı havuzundaki bağlantılar açıldıkları döngüye bağlıdır,
    her çağrıda yeni döngü açmak ikinci görevde "attached to a different loop" hatası verir.
    """
    global _loop
    if _loop is None or _loop.is_closed():
        _loop = asyncio.new_event_loop()
        asyncio.set_event_loop(_loop)
    return _loop.run_until_complete(coro)
