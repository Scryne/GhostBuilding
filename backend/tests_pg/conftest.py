"""
Gerçek PostGIS testleri: `TEST_DATABASE_URL=postgresql+asyncpg://… pytest tests_pg`

SQLite'lı ana testlerden ayrı süreçte koşar (onlar modelleri kopya sınıflarla değiştirir). Veritabanı
`alembic upgrade head` görmüş, adı "test" içeren BOŞ bir veritabanı olmalıdır: tablolar temizlenir.
"""

from __future__ import annotations

import os

URL = os.environ.get("TEST_DATABASE_URL", "")
if not URL or "test" not in URL.rsplit("/", 1)[-1]:
    raise RuntimeError("TEST_DATABASE_URL gerekli ve veritabanı adı 'test' içermeli (tablolar temizlenir).")
os.environ["DATABASE_URL"] = URL
os.environ.setdefault("SECRET_KEY", "yalniz-test-icin-uzun-bir-anahtar-0123456789")

from collections.abc import AsyncIterator, Iterator  # noqa: E402
from pathlib import Path  # noqa: E402
from unittest.mock import AsyncMock, MagicMock, patch  # noqa: E402

import pytest  # noqa: E402
import pytest_asyncio  # noqa: E402
from httpx import ASGITransport, AsyncClient  # noqa: E402
from sqlalchemy import text  # noqa: E402

from app.config import settings  # noqa: E402
from app.db.session import AsyncSessionLocal, engine  # noqa: E402
from app.main import app  # noqa: E402


@pytest_asyncio.fixture(autouse=True)
async def clean() -> AsyncIterator[None]:
    async with engine.begin() as conn:
        await conn.execute(text("TRUNCATE place_votes, verifications, anomaly_images, anomalies, scan_jobs, users CASCADE"))
    yield


@pytest.fixture(autouse=True)
def media(tmp_path: Path) -> Iterator[Path]:
    with patch.object(settings, "STORAGE_ROOT", str(tmp_path)):
        yield tmp_path / "anomaly_images"


@pytest_asyncio.fixture
async def client() -> AsyncIterator[AsyncClient]:
    redis = AsyncMock()
    redis.get.return_value = None
    redis.pipeline = MagicMock(return_value=redis)
    redis.execute.return_value = [1, True]
    with (
        patch("app.services.auth_service._get_redis", return_value=redis),
        patch("app.middleware.rate_limiter._get_redis", return_value=None),
    ):
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as ac:
            yield ac


@pytest_asyncio.fixture
async def db() -> AsyncIterator[object]:
    async with AsyncSessionLocal() as session:
        yield session
