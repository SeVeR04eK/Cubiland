import hashlib
import hmac

import redis.asyncio as redis_async

from src.core.config import settings
from src.modules.identity.application.contracts import LoginIdentifier
from src.modules.identity.domain.exceptions import AccountThrottleUnavailableError
from src.modules.identity.domain.value_objects.email import Email


class RedisAccountLoginThrottle:
    """Count failed logins per (account, client IP) pair in Redis.

    This complements the per-IP slowapi limits by limiting attempts on one
    account. Redis errors raise AccountThrottleUnavailableError (fail closed,
    login returns 503) rather than letting attempts through unthrottled.
    """

    def __init__(self, redis: redis_async.Redis) -> None:
        if settings.login_abuse_hmac_key is None:
            raise AccountThrottleUnavailableError(
                "Login abuse HMAC key is not configured."
            )
        self._redis = redis

    def _key(self, identity: LoginIdentifier, client_ip: str) -> str:
        hmac_key = settings.login_abuse_hmac_key
        if hmac_key is None:
            raise AccountThrottleUnavailableError(
                "Login abuse HMAC key is not configured."
            )
        normalized_identity = (
            identity.value
            if isinstance(identity, Email)
            else f"username:{identity.value}"
        )
        combined = f"{normalized_identity}:{client_ip}"
        # HMAC the key so Redis never stores emails or IPs in readable form.
        digest = hmac.new(
            hmac_key.get_secret_value().encode("utf-8"),
            combined.encode("utf-8"),
            hashlib.sha256,
        ).hexdigest()
        return f"login-abuse:{digest}"

    async def is_limited(self, identity: LoginIdentifier, client_ip: str) -> bool:
        try:
            count = await self._redis.get(self._key(identity, client_ip))
            return count is not None and int(count) >= settings.login_abuse_limit
        except (redis_async.RedisError, ValueError) as error:
            raise AccountThrottleUnavailableError(
                "Account-aware login throttle is unavailable."
            ) from error

    async def record_failure(self, identity: LoginIdentifier, client_ip: str) -> None:
        key = self._key(identity, client_ip)
        try:
            # Atomic INCR and EXPIRE using Lua script
            # Ensure TTL is set only on the first increment
            script = self._redis.register_script("""
            local count = redis.call('INCR', KEYS[1])
            if tonumber(count) == 1 then
                redis.call('EXPIRE', KEYS[1], ARGV[1])
            end
            return count
            """)
            await script(keys=[key], args=[str(settings.login_abuse_window_seconds)])
        except redis_async.RedisError as error:
            raise AccountThrottleUnavailableError(
                "Account-aware login throttle is unavailable."
            ) from error

    async def clear(self, identity: LoginIdentifier, client_ip: str) -> None:
        try:
            await self._redis.delete(self._key(identity, client_ip))
        except redis_async.RedisError as error:
            raise AccountThrottleUnavailableError(
                "Account-aware login throttle is unavailable."
            ) from error
