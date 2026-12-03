import pytest
import redis.asyncio as redis_async
from pydantic import SecretStr

from src.core.config import settings
from src.modules.identity.infrastructure.account_login_throttle import (
    RedisAccountLoginThrottle,
)


@pytest.fixture
async def redis_client():
    client = redis_async.from_url("redis://127.0.0.1:6379/15")
    try:
        await client.ping()
    except Exception:
        pytest.skip("Redis is not available")

    yield client
    await client.flushdb()
    await client.aclose()


@pytest.fixture
def throttle(redis_client, monkeypatch):
    monkeypatch.setattr(
        settings,
        "login_abuse_hmac_key",
        SecretStr("test-key-at-least-32-bytes-long-for-security"),
    )
    monkeypatch.setattr(settings, "login_abuse_limit", 5)
    monkeypatch.setattr(settings, "login_abuse_window_seconds", 60)
    return RedisAccountLoginThrottle(redis_client)


@pytest.mark.anyio
async def test_redis_throttle_atomic_record_failure(throttle, redis_client):
    email = "test@example.com"
    ip = "192.168.1.1"
    key = throttle._key(email, ip)

    # First increment
    await throttle.record_failure(email, ip)
    count = await redis_client.get(key)
    assert int(count) == 1
    ttl = await redis_client.ttl(key)
    assert 0 < ttl <= 60

    # Subsequent increments
    await throttle.record_failure(email, ip)
    count = await redis_client.get(key)
    assert int(count) == 2

    # TTL should not be reset (it should stay around the same or decrease)
    new_ttl = await redis_client.ttl(key)
    assert new_ttl <= ttl


@pytest.mark.anyio
async def test_redis_throttle_is_limited(throttle):
    email = "limit@example.com"
    ip = "1.1.1.1"

    for _ in range(4):
        await throttle.record_failure(email, ip)
        assert await throttle.is_limited(email, ip) is False

    await throttle.record_failure(email, ip)
    assert await throttle.is_limited(email, ip) is True


@pytest.mark.anyio
async def test_redis_throttle_clear(throttle, redis_client):
    email = "clear@example.com"
    ip = "2.2.2.2"
    key = throttle._key(email, ip)

    await throttle.record_failure(email, ip)
    assert await redis_client.exists(key)

    await throttle.clear(email, ip)
    assert not await redis_client.exists(key)
