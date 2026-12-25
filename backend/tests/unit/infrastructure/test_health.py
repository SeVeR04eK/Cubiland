import asyncio
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from time import monotonic

import pytest
from pydantic import SecretStr
from sqlalchemy.ext.asyncio import create_async_engine
from sqlalchemy.pool import NullPool

from src.core.config import settings
from src.infrastructure import health

PASSWORD = "secret-password"


@asynccontextmanager
async def _silent_server() -> AsyncIterator[int]:
    """Accept connections, but never answer, as a service that hangs."""
    release = asyncio.Event()

    async def hang(_reader: asyncio.StreamReader, writer: asyncio.StreamWriter) -> None:
        await release.wait()
        writer.close()

    server = await asyncio.start_server(hang, "127.0.0.1", 0)
    try:
        yield server.sockets[0].getsockname()[1]
    finally:
        release.set()
        server.close()


def _use_port(monkeypatch: pytest.MonkeyPatch, port: int) -> None:
    host = f"cubiland:{PASSWORD}@127.0.0.1:{port}"
    monkeypatch.setattr(settings, "redis_url", SecretStr(f"redis://{host}/0"))
    monkeypatch.setattr(settings, "celery_broker_url", SecretStr(f"amqp://{host}//"))
    monkeypatch.setattr(
        health,
        "engine",
        create_async_engine(
            f"postgresql+asyncpg://{host}/cubiland_test", poolclass=NullPool
        ),
    )


def test_services_that_do_not_answer_are_unhealthy_after_the_timeout(
    monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    monkeypatch.setattr(health, "CHECK_TIMEOUT_SECONDS", 0.5)
    # Longer, so that the timeout of the whole check is the one that ends it.
    monkeypatch.setattr(health, "CONNECT_TIMEOUT_SECONDS", 1.0)

    async def check() -> tuple[health.DependencyHealth, float]:
        async with _silent_server() as port:
            _use_port(monkeypatch, port)
            started = monotonic()
            return await health.check_dependencies(), monotonic() - started

    result, seconds = asyncio.run(check())

    assert result == health.DependencyHealth(
        database=False, redis=False, rabbitmq=False
    )
    assert not result.is_ready
    # The checks run at the same time, not one after another.
    assert seconds < 1.0
    output = capsys.readouterr()
    assert PASSWORD not in output.out + output.err


def test_dependencies_without_a_url_are_unhealthy(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    async def reachable() -> None:
        pass

    monkeypatch.setattr(health, "_check_database", reachable)
    monkeypatch.setattr(settings, "redis_url", None)
    monkeypatch.setattr(settings, "celery_broker_url", None)

    result = asyncio.run(health.check_dependencies())

    assert result == health.DependencyHealth(database=True, redis=False, rabbitmq=False)
