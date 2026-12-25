"""The readiness check against real services, and against missing ones."""

import os
import socket
from collections.abc import AsyncIterator

import httpx2
import pytest
from pydantic import SecretStr
from sqlalchemy.ext.asyncio import create_async_engine
from sqlalchemy.pool import NullPool

from src.core.config import settings
from src.infrastructure import health
from src.main import api_app

pytestmark = pytest.mark.anyio

# Its own variable, so that the tests never use the broker of the application.
# Without it they are skipped, but with it an unreachable broker is a failure.
RABBITMQ_URL = os.environ.get("TEST_RABBITMQ_URL")


@pytest.fixture
async def client(monkeypatch: pytest.MonkeyPatch) -> AsyncIterator[httpx2.AsyncClient]:
    if RABBITMQ_URL is None or settings.test_database_url is None:
        pytest.skip("TEST_RABBITMQ_URL or TEST_DATABASE_URL is not set")
    _use_database(monkeypatch, settings.test_database_url.get_secret_value())
    monkeypatch.setattr(settings, "celery_broker_url", SecretStr(RABBITMQ_URL))
    async with httpx2.AsyncClient(
        transport=httpx2.ASGITransport(app=api_app), base_url="http://test"
    ) as opened:
        yield opened


def _use_database(monkeypatch: pytest.MonkeyPatch, url: str) -> None:
    engine = create_async_engine(url, poolclass=NullPool)
    monkeypatch.setattr(health, "engine", engine)


def _closed_port() -> int:
    with socket.socket() as opened:
        opened.bind(("127.0.0.1", 0))
        return opened.getsockname()[1]


async def test_service_is_ready_when_it_reaches_every_dependency(
    client: httpx2.AsyncClient,
) -> None:
    response = await client.get("/health/ready")

    assert response.status_code == 200, response.text
    assert response.json()["dependencies"] == {
        "database": "healthy",
        "redis": "healthy",
        "rabbitmq": "healthy",
    }


@pytest.mark.parametrize("unavailable", ["database", "redis", "rabbitmq"])
async def test_service_is_unready_but_alive_without_a_dependency(
    client: httpx2.AsyncClient, monkeypatch: pytest.MonkeyPatch, unavailable: str
) -> None:
    host = f"127.0.0.1:{_closed_port()}"
    if unavailable == "database":
        _use_database(monkeypatch, f"postgresql+asyncpg://postgres@{host}/cubiland")
    elif unavailable == "redis":
        monkeypatch.setattr(settings, "redis_url", SecretStr(f"redis://{host}/0"))
    else:
        broker = SecretStr(f"amqp://guest:guest@{host}//")
        monkeypatch.setattr(settings, "celery_broker_url", broker)

    ready = await client.get("/health/ready")
    live = await client.get("/health/live")

    assert ready.status_code == 503
    dependencies = ready.json()["dependencies"]
    assert [name for name in dependencies if dependencies[name] == "unhealthy"] == [
        unavailable
    ]
    assert live.status_code == 200
