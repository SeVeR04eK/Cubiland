"""Whether the services that the API depends on can be reached."""

import asyncio
from collections.abc import Awaitable, Callable
from dataclasses import dataclass

import redis.asyncio as redis_async
import structlog
from kombu import Connection
from pydantic import SecretStr
from sqlalchemy import text

from src.core.config import settings
from src.infrastructure.database.engine import engine

logger = structlog.get_logger(__name__)

# A probe usually waits about five seconds. Every check ends earlier, so that the
# probe gets the answer "unhealthy" instead of none.
CHECK_TIMEOUT_SECONDS = 3.0
CONNECT_TIMEOUT_SECONDS = 2.0


class DependencyNotConfiguredError(Exception):
    """The settings have no URL for the dependency."""


@dataclass(frozen=True, slots=True)
class DependencyHealth:
    database: bool
    redis: bool
    rabbitmq: bool

    @property
    def is_ready(self) -> bool:
        return self.database and self.redis and self.rabbitmq


async def check_dependencies() -> DependencyHealth:
    """Try to reach every dependency at the same time."""
    database, redis, rabbitmq = await asyncio.gather(
        _is_healthy("database", _check_database),
        _is_healthy("redis", _check_redis),
        _is_healthy("rabbitmq", _check_rabbitmq),
    )
    return DependencyHealth(database=database, redis=redis, rabbitmq=rabbitmq)


async def _is_healthy(name: str, check: Callable[[], Awaitable[None]]) -> bool:
    try:
        async with asyncio.timeout(CHECK_TIMEOUT_SECONDS):
            await check()
    except Exception as error:
        # Only the type: the message can contain the URL with its password.
        logger.warning(
            "health_check_dependency_unhealthy",
            dependency=name,
            error_type=type(error).__name__,
        )
        return False
    return True


async def _check_database() -> None:
    async with engine.connect() as connection:
        await connection.execute(text("SELECT 1"))


async def _check_redis() -> None:
    async with redis_async.from_url(
        _configured(settings.redis_url),
        socket_connect_timeout=CONNECT_TIMEOUT_SECONDS,
        socket_timeout=CONNECT_TIMEOUT_SECONDS,
    ) as client:
        await client.ping()


async def _check_rabbitmq() -> None:
    # Kombu blocks. A timeout does not stop the thread, but the connection
    # attempt has a timeout of its own, so the thread ends soon after.
    await asyncio.to_thread(_connect_to_rabbitmq)


def _connect_to_rabbitmq() -> None:
    with Connection(
        _configured(settings.celery_broker_url),
        connect_timeout=CONNECT_TIMEOUT_SECONDS,
    ) as connection:
        # Unlike connect(), do not sleep and try again: the next probe does that.
        connection.ensure_connection(max_retries=0)
        # Closing waits for the answer of the broker, by default without a limit.
        # A broker that hangs would keep the thread of every probe.
        connection.connection.transport.sock.settimeout(CONNECT_TIMEOUT_SECONDS)


def _configured(url: SecretStr | None) -> str:
    if url is None:
        raise DependencyNotConfiguredError
    return url.get_secret_value()
