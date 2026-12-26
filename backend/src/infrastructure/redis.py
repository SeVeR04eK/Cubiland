"""Shared Redis client management for application lifecycle."""

import redis.asyncio as redis_async

from src.core.config import settings

# For account login throttling and for counting visits
_redis_client: redis_async.Redis | None = None


def get_redis_client() -> redis_async.Redis | None:
    """Return the shared Redis client, or None where it is not configured."""
    return _redis_client


async def initialize_redis_client() -> None:
    """Initialize the shared Redis client if configuration is available."""
    global _redis_client
    # Without both settings account throttling stays disabled (dev/tests), and
    # visits are not counted. When they are set, an unreachable Redis aborts
    # startup instead of silently running unthrottled.
    if settings.redis_url is not None and settings.login_abuse_hmac_key is not None:
        _redis_client = redis_async.from_url(
            settings.redis_url.get_secret_value(),
            socket_connect_timeout=2,
            socket_timeout=2,
        )
        try:
            await _redis_client.ping()
        except Exception as error:
            await _redis_client.aclose()
            _redis_client = None
            raise RuntimeError(
                "Redis must be reachable for account login throttling."
            ) from error


async def close_redis_client() -> None:
    """Close the shared Redis client."""
    global _redis_client
    if _redis_client is not None:
        await _redis_client.aclose()
        _redis_client = None
