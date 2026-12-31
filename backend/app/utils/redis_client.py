"""
redis_client.py — Süreç başına tek, paylaşılan async Redis istemcisi.

Eskiden her istek (hız sınırı, token iptali, tarama durumu, sağlık) kendi bağlantı havuzunu açıp
kapatıyordu; bazı yollarda hiç kapatmıyordu. İstemci olay döngüsüne bağlı olduğu için döngü başına
bir tane tutulur. Zaman aşımları kısa: Redis yoksa istek saniyelerce bekletilmez.
"""

from __future__ import annotations

import asyncio
import weakref

import redis.asyncio as aioredis

from app.config import settings

_clients: "weakref.WeakKeyDictionary[asyncio.AbstractEventLoop, aioredis.Redis]" = weakref.WeakKeyDictionary()


def get_shared_redis() -> aioredis.Redis:
    """Çalışan olay döngüsünün Redis istemcisi (bağlantı ilk komutta kurulur). Kapatılmaz, paylaşılır."""
    loop = asyncio.get_running_loop()
    client = _clients.get(loop)
    if client is None:
        client = aioredis.from_url(
            settings.REDIS_URL,
            decode_responses=True,
            socket_connect_timeout=2,
            socket_timeout=5,
            health_check_interval=30,
        )
        _clients[loop] = client
    return client


async def close_shared_redis() -> None:
    """Uygulama kapanırken çağrılır."""
    client = _clients.pop(asyncio.get_running_loop(), None)
    if client is not None:
        await client.aclose()
