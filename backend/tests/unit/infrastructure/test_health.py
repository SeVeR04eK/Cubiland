import asyncio
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from struct import pack, unpack
from time import monotonic

import pytest
import structlog
from pydantic import SecretStr
from sqlalchemy.ext.asyncio import create_async_engine
from sqlalchemy.pool import NullPool
from structlog.testing import capture_logs

from src.core.config import settings
from src.infrastructure import health

PASSWORD = "secret-password"


@asynccontextmanager
async def _silent_server(*, opens_amqp: bool = False) -> AsyncIterator[int]:
    """Accept connections, but never answer, as a service that hangs.

    With ``opens_amqp`` it hangs only after it has opened an AMQP connection.
    """
    release = asyncio.Event()

    async def hang(reader: asyncio.StreamReader, writer: asyncio.StreamWriter) -> None:
        if opens_amqp:
            await _open_amqp_connection(reader, writer)
        await release.wait()
        writer.close()

    server = await asyncio.start_server(hang, "127.0.0.1", 0)
    try:
        yield server.sockets[0].getsockname()[1]
    finally:
        release.set()
        server.close()


async def _open_amqp_connection(
    reader: asyncio.StreamReader, writer: asyncio.StreamWriter
) -> None:
    def send(method_id: int, arguments: bytes) -> None:
        # All methods here belong to class 10, "connection", on channel 0.
        payload = pack(">HH", 10, method_id) + arguments
        writer.write(pack(">BHI", 1, 0, len(payload)) + payload + b"\xce")

    async def receive() -> None:
        _type, _channel, size = unpack(">BHI", await reader.readexactly(7))
        await reader.readexactly(size + 1)

    await reader.readexactly(len(b"AMQP\x00\x00\x09\x01"))
    # Start: version 0-9, no properties, the mechanisms and the locales.
    send(10, pack(">BBI", 0, 9, 0) + pack(">I5sI5s", 5, b"PLAIN", 5, b"en_US"))
    await receive()  # StartOk
    send(30, pack(">HIH", 0, 131_072, 0))  # Tune
    await receive()  # TuneOk
    await receive()  # Open
    send(41, b"\x00")  # OpenOk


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
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(health, "CHECK_TIMEOUT_SECONDS", 0.5)
    # Longer, so that the timeout of the whole check is the one that ends it.
    monkeypatch.setattr(health, "CONNECT_TIMEOUT_SECONDS", 1.0)
    # capture_logs() misses a logger that was used before another test configured
    # the logging again, because the logger keeps its first configuration.
    monkeypatch.setattr(health, "logger", structlog.get_logger())

    async def check() -> tuple[health.DependencyHealth, float]:
        async with _silent_server() as port:
            _use_port(monkeypatch, port)
            started = monotonic()
            return await health.check_dependencies(), monotonic() - started

    with capture_logs() as events:
        result, seconds = asyncio.run(check())

    assert result == health.DependencyHealth(
        database=False, redis=False, rabbitmq=False
    )
    assert not result.is_ready
    # The checks run at the same time, not one after another.
    assert seconds < 1.0
    assert {event["dependency"] for event in events} == {
        "database",
        "redis",
        "rabbitmq",
    }
    assert PASSWORD not in repr(events)


def test_broker_that_hangs_while_closing_does_not_keep_the_thread(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(health, "CONNECT_TIMEOUT_SECONDS", 0.5)

    async def check() -> None:
        async with _silent_server(opens_amqp=True) as port:
            _use_port(monkeypatch, port)
            async with asyncio.timeout(3):
                await asyncio.to_thread(health._connect_to_rabbitmq)

    asyncio.run(check())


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
