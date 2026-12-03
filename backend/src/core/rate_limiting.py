import inspect
import ipaddress
import math
import time

import structlog
from fastapi import Request
from fastapi.responses import JSONResponse
from slowapi import Limiter
from slowapi.errors import RateLimitExceeded

from src.core.config import settings

logger = structlog.get_logger(__name__)


def _trusted_proxy_networks() -> tuple[
    ipaddress.IPv4Network | ipaddress.IPv6Network, ...
]:
    networks: list[ipaddress.IPv4Network | ipaddress.IPv6Network] = []
    for value in settings.trusted_proxy_ips.split(","):
        value = value.strip()
        if not value:
            raise ValueError("TRUSTED_PROXY_IPS contains an empty proxy address.")
        try:
            networks.append(ipaddress.ip_network(value, strict=False))
        except ValueError as error:
            raise ValueError(
                f"TRUSTED_PROXY_IPS contains invalid proxy address: {value}"
            ) from error
    return tuple(networks)


def client_ip(request: Request) -> str:
    peer = request.client.host if request.client is not None else "unknown"
    try:
        peer_address = ipaddress.ip_address(peer)
    except ValueError:
        return "unknown"

    trusted_networks = _trusted_proxy_networks()
    peer_is_trusted = any(
        peer_address.version == network.version and peer_address in network
        for network in trusted_networks
    )
    if not peer_is_trusted:
        return str(peer_address)

    forwarded = request.headers.get("x-forwarded-for")
    if forwarded is None:
        return str(peer_address)

    chain: list[ipaddress.IPv4Address | ipaddress.IPv6Address] = []
    try:
        for value in forwarded.split(","):
            value = value.strip()
            if not value:
                raise ValueError
            chain.append(ipaddress.ip_address(value))
    except ValueError:
        return str(peer_address)

    for address in reversed(chain):
        address_is_trusted = any(
            address.version == network.version and address in network
            for network in trusted_networks
        )
        if not address_is_trusted:
            return str(address)

    return str(chain[-1]) if chain else str(peer_address)


def _redis_storage_uri() -> str:
    if settings.environment == "production" and settings.redis_url is not None:
        return settings.redis_url.get_secret_value()
    return "memory://"


limiter = Limiter(
    key_func=client_ip,
    default_limits=[settings.default_api_rate_limit],
    storage_uri=_redis_storage_uri(),
    # Redis needs numeric values although SlowAPI types its options as strings.
    storage_options={
        "socket_connect_timeout": 2,  # type: ignore[dict-item]
        "socket_timeout": 2,  # type: ignore[dict-item]
    },
    swallow_errors=settings.environment != "production",
)


async def enforce_default_rate_limit(request: Request) -> None:
    request_limiter = request.app.state.limiter
    endpoint = request.scope.get("endpoint")
    request_limiter._check_request_limit(
        request,
        endpoint,
        in_middleware=True,
    )


async def rate_limit_exceeded_handler(
    request: Request,
    _exc: Exception,
) -> JSONResponse:
    if not isinstance(_exc, RateLimitExceeded):
        raise TypeError("Unexpected rate limit exception type.")
    logger.warning("security_event_rate_limit_violation")
    retry_after = None
    limit = _exc.limit
    if limit is not None:
        request_limiter = request.app.state.limiter
        endpoint = request.scope.get("endpoint")
        endpoint_key = (
            request.scope.get("path", "")
            if request_limiter._key_style == "url"
            else f"{endpoint.__module__}.{endpoint.__name__}"
            if endpoint is not None
            else request.scope.get("path", "")
        )
        scope = limit.scope or endpoint_key
        if limit.per_method:
            scope += f":{request.method}"
        key = (
            limit.key_func(request)
            if "request" in inspect.signature(limit.key_func).parameters
            else limit.key_func()
        )
        keys = [key, scope]
        if request_limiter._key_prefix:
            keys.insert(0, request_limiter._key_prefix)
        try:
            window_stats = request_limiter.limiter.get_window_stats(
                limit.limit,
                *keys,
            )
        except Exception as error:
            logger.warning(
                "rate_limit_window_stats_unavailable",
                error_type=type(error).__name__,
            )
            window_stats = None
        if window_stats is not None:
            retry_after = max(
                1,
                math.ceil(window_stats[0] + 1 - time.time()),
            )
    return JSONResponse(
        status_code=429,
        content={
            "error": {
                "code": "TOO_MANY_REQUESTS",
                "message": "Too many requests.",
                "details": [],
            }
        },
        headers={"Retry-After": str(retry_after if retry_after is not None else 60)},
    )
