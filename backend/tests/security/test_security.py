import asyncio
import json
import uuid
from io import StringIO

import httpx
import pytest
from fastapi import Depends, FastAPI, HTTPException, Response
from fastapi.testclient import TestClient
from pydantic import SecretStr
from slowapi import Limiter
from slowapi.errors import RateLimitExceeded
from slowapi.middleware import SlowAPIASGIMiddleware
from starlette.requests import Request

from src.core.logging import configure_logging
from src.core.rate_limiting import (
    _redis_storage_uri,
    _trusted_proxy_networks,
    client_ip,
    enforce_default_rate_limit,
    rate_limit_exceeded_handler,
)
from src.main import api_router
from src.modules.identity.application.password_policy import validate_password
from src.modules.identity.domain.exceptions import (
    CompromisedPasswordCheckUnavailableError,
    InvalidCredentialsError,
    InvalidPasswordError,
)
from src.modules.identity.domain.value_objects.device import Device
from src.modules.identity.infrastructure.compromised_password import (
    PwnedPasswordsChecker,
)
from src.modules.identity.presentation.dependencies import (
    get_registration_service,
    validate_cookie_request,
)
from src.modules.identity.presentation.router import login
from src.modules.identity.presentation.schemas import LoginRequest


@pytest.fixture(autouse=True)
def restore_structlog_defaults():
    import structlog

    structlog.reset_defaults()
    yield
    structlog.reset_defaults()


def _request(
    peer: str,
    forwarded_for: str | None = None,
) -> Request:
    headers = []
    if forwarded_for is not None:
        headers.append((b"x-forwarded-for", forwarded_for.encode()))
    return Request(
        {
            "type": "http",
            "http_version": "1.1",
            "method": "POST",
            "scheme": "http",
            "path": "/api/v1/auth/login",
            "raw_path": b"/api/v1/auth/login",
            "query_string": b"",
            "root_path": "",
            "server": ("testserver", 80),
            "client": (peer, 1234),
            "headers": headers,
        }
    )


def test_trusted_proxy_uses_rightmost_untrusted_address() -> None:
    request = _request(
        "127.0.0.1",
        "198.51.100.20, 10.0.0.8, 127.0.0.1",
    )

    assert client_ip(request) == "10.0.0.8"


def test_untrusted_peer_never_uses_forwarded_address() -> None:
    request = _request("203.0.113.10", "198.51.100.20")

    assert client_ip(request) == "203.0.113.10"


def test_malformed_forwarded_chain_is_not_trusted() -> None:
    request = _request("127.0.0.1", "198.51.100.20, not-an-ip")

    assert client_ip(request) == "127.0.0.1"


def test_proxy_network_parser_rejects_invalid_config(monkeypatch) -> None:
    monkeypatch.setattr(
        "src.core.rate_limiting.settings.trusted_proxy_ips",
        "127.0.0.1,invalid",
    )

    with pytest.raises(ValueError, match="invalid proxy address"):
        _trusted_proxy_networks()


def test_development_uses_isolated_memory_storage(monkeypatch) -> None:
    monkeypatch.setattr("src.core.rate_limiting.settings.environment", "development")
    monkeypatch.setattr("src.core.rate_limiting.settings.redis_url", None)

    assert _redis_storage_uri() == "memory://"


def test_production_redis_uri_is_used(monkeypatch) -> None:
    import src.core.rate_limiting as rate_module

    monkeypatch.setattr(rate_module.settings, "environment", "production")
    monkeypatch.setattr(
        rate_module.settings,
        "redis_url",
        SecretStr("redis://redis.example:6379/4"),
    )

    assert _redis_storage_uri() == "redis://redis.example:6379/4"


def test_redis_storage_accepts_configured_url() -> None:
    limiter = Limiter(
        key_func=lambda request: "redis-test",
        storage_uri="redis://127.0.0.1:6379/15",
    )
    assert limiter._limiter.storage is not None


def test_endpoint_returns_429_with_redis_storage() -> None:
    test_key = f"redis-429-{uuid.uuid4()}"
    limiter = Limiter(
        key_func=lambda request: test_key,
        storage_uri="redis://127.0.0.1:6379/15",
    )
    app = FastAPI()
    app.state.limiter = limiter
    app.add_middleware(SlowAPIASGIMiddleware)
    app.add_exception_handler(RateLimitExceeded, rate_limit_exceeded_handler)

    @app.get("/redis-limited")
    @limiter.limit("1/minute")
    async def redis_limited(request: Request) -> dict[str, str]:
        return {"status": "ok"}

    client = TestClient(app)
    assert client.get("/redis-limited").status_code == 200
    response = client.get("/redis-limited")

    assert response.status_code == 429
    assert int(response.headers["retry-after"]) >= 1
    assert json.loads(response.content)["error"]["code"] == "TOO_MANY_REQUESTS"


def test_endpoint_returns_documented_429_error() -> None:
    limiter = Limiter(key_func=lambda request: "429-test", storage_uri="memory://")
    app = FastAPI()
    app.state.limiter = limiter
    app.add_middleware(SlowAPIASGIMiddleware)
    app.add_exception_handler(RateLimitExceeded, rate_limit_exceeded_handler)

    @app.get("/limited")
    @limiter.limit("1/minute")
    async def limited(request: Request) -> dict[str, str]:
        return {"status": "ok"}

    client = TestClient(app)
    assert client.get("/limited").status_code == 200
    response = client.get("/limited")

    assert response.status_code == 429
    assert response.headers.get("retry-after") is not None
    assert int(response.headers["retry-after"]) >= 1
    assert json.loads(response.content)["error"]["code"] == "TOO_MANY_REQUESTS"
    assert set(json.loads(response.content)["error"]) == {
        "code",
        "message",
        "details",
    }


def test_default_rate_limit_covers_nested_router_and_survives_window_lookup_failure(
    monkeypatch,
) -> None:
    class FakeRegistrationService:
        async def verify_email(self, _token: str) -> None:
            return None

    request_limiter = Limiter(
        key_func=lambda request: "nested-router-rate-limit-test",
        default_limits=["1/minute"],
        storage_uri="memory://",
    )
    app = FastAPI(dependencies=[Depends(enforce_default_rate_limit)])
    app.state.limiter = request_limiter
    app.include_router(api_router)
    app.add_exception_handler(RateLimitExceeded, rate_limit_exceeded_handler)
    app.dependency_overrides[get_registration_service] = FakeRegistrationService
    client = TestClient(app)

    response = client.post(
        "/api/v1/auth/verify-email",
        json={"token": "test-token"},
    )
    assert response.status_code == 204

    def fail_window_lookup(*_args, **_kwargs):
        raise RuntimeError("storage unavailable")

    monkeypatch.setattr(
        request_limiter.limiter,
        "get_window_stats",
        fail_window_lookup,
    )
    limited_response = client.post(
        "/api/v1/auth/verify-email",
        json={"token": "test-token"},
    )

    assert limited_response.status_code == 429
    assert limited_response.headers["retry-after"] == "60"
    assert limited_response.json()["error"]["code"] == "TOO_MANY_REQUESTS"


@pytest.mark.parametrize(
    ("environment", "redis_url"),
    [
        ("production", None),
        ("production", "redis://127.0.0.1:1/0"),
    ],
)
def test_production_redis_configuration_or_failure_is_not_silent(
    environment: str,
    redis_url: str | None,
    monkeypatch,
) -> None:
    import src.main as main_module

    monkeypatch.setattr(main_module.settings, "environment", environment)
    monkeypatch.setattr(main_module.settings, "redis_url", redis_url)

    if redis_url is None:
        with pytest.raises(RuntimeError, match="REDIS_URL"):
            asyncio.run(main_module.validate_production_redis())
    else:
        monkeypatch.setattr(
            main_module.settings,
            "redis_url",
            SecretStr(redis_url),
        )
        with pytest.raises(RuntimeError, match="Redis must be reachable"):
            asyncio.run(main_module.validate_production_redis())


@pytest.mark.parametrize(
    ("password", "valid"),
    [
        ("correct horse battery", True),
        ("abcdefgh", True),
        ("short", False),
        ("x" * 129, False),
        ("password1", False),
        ("Welcome", False),
    ],
)
def test_password_policy(password: str, valid: bool) -> None:
    if valid:
        validate_password(password)
    else:
        with pytest.raises(InvalidPasswordError):
            validate_password(password)


class FakeAccountThrottle:
    def __init__(self) -> None:
        self.failures: dict[str, int] = {}
        self.limit = 5

    async def is_limited(self, email: str, client_ip: str) -> bool:
        return self.failures.get(email.casefold(), 0) >= self.limit

    async def record_failure(self, email: str, client_ip: str) -> None:
        key = email.strip().casefold()
        self.failures[key] = self.failures.get(key, 0) + 1

    async def clear(self, email: str, client_ip: str) -> None:
        self.failures.pop(email.strip().casefold(), None)


@pytest.mark.anyio
async def test_account_throttle_isolated_by_normalized_account() -> None:
    throttle = FakeAccountThrottle()
    await throttle.record_failure("User@example.com", "127.0.0.1")
    await throttle.record_failure("USER@example.com", "127.0.0.1")

    assert await throttle.is_limited("user@example.com", "127.0.0.1") is False
    for _ in range(3):
        await throttle.record_failure("user@example.com", "127.0.0.1")

    assert await throttle.is_limited("user@example.com", "127.0.0.1") is True
    assert await throttle.is_limited("other@example.com", "127.0.0.1") is False


@pytest.mark.anyio
async def test_pwned_password_known_breach_uses_only_sha1_prefix() -> None:
    password = "known-compromised-password"
    digest = __import__("hashlib").sha1(password.encode()).hexdigest().upper()
    prefix, suffix = digest[:5], digest[5:]

    async def handler(request: httpx.Request) -> httpx.Response:
        assert str(request.url).endswith(prefix)
        assert password not in str(request.url)
        assert digest not in str(request.url)
        return httpx.Response(
            200,
            text=f"{suffix}:123\n00000000000000000000000000000000000:1",
        )

    checker = PwnedPasswordsChecker(
        base_url="https://example.test/range/",
        transport=httpx.MockTransport(handler),
    )
    assert await checker.is_compromised(password) is True


@pytest.mark.anyio
async def test_pwned_password_absent_result() -> None:
    async def handler(_request: httpx.Request) -> httpx.Response:
        return httpx.Response(
            200,
            text="AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA:12",
        )

    checker = PwnedPasswordsChecker(
        base_url="https://example.test/range/",
        transport=httpx.MockTransport(handler),
    )
    assert await checker.is_compromised("not-in-breach-list") is False


@pytest.mark.anyio
@pytest.mark.parametrize(
    "body",
    [
        "",
        "not-a-hex-suffix:1",
        f"{'A' * 35}:not-a-count",
        f"{'A' * 35}:-1",
    ],
)
async def test_pwned_password_malformed_body_fails_closed(body: str) -> None:
    async def handler(_request: httpx.Request) -> httpx.Response:
        return httpx.Response(200, text=body)

    checker = PwnedPasswordsChecker(
        base_url="https://example.test/range/",
        transport=httpx.MockTransport(handler),
    )
    with pytest.raises(CompromisedPasswordCheckUnavailableError):
        await checker.is_compromised("any-password")


@pytest.mark.anyio
@pytest.mark.parametrize(
    ("status", "text"),
    [
        (429, "rate limited"),
        (500, "server error"),
    ],
)
async def test_pwned_password_provider_error(status: int, text: str) -> None:
    async def handler(_request: httpx.Request) -> httpx.Response:
        return httpx.Response(status, text=text)

    checker = PwnedPasswordsChecker(
        base_url="https://example.test/range/",
        transport=httpx.MockTransport(handler),
    )
    with pytest.raises(CompromisedPasswordCheckUnavailableError):
        await checker.is_compromised("any-password")


@pytest.mark.anyio
async def test_pwned_password_zero_count_padding_match_is_not_compromised() -> None:
    async def handler(_request: httpx.Request) -> httpx.Response:
        return httpx.Response(200, text=f"{'F' * 35}:0")

    checker = PwnedPasswordsChecker(
        base_url="https://example.test/range/",
        transport=httpx.MockTransport(handler),
    )
    assert await checker.is_compromised("any-password") is False


@pytest.mark.anyio
async def test_pwned_password_timeout_fails_closed() -> None:
    async def handler(_request: httpx.Request) -> httpx.Response:
        raise httpx.ReadTimeout("timed out")

    checker = PwnedPasswordsChecker(
        base_url="https://example.test/range/",
        timeout_seconds=0.1,
        transport=httpx.MockTransport(handler),
    )
    with pytest.raises(CompromisedPasswordCheckUnavailableError):
        await checker.is_compromised("any-password")


@pytest.mark.anyio
async def test_pwned_password_protocol_error_fails_closed() -> None:
    async def handler(_request: httpx.Request) -> httpx.Response:
        raise httpx.RemoteProtocolError("malformed response")

    checker = PwnedPasswordsChecker(
        base_url="https://example.test/range/",
        transport=httpx.MockTransport(handler),
    )
    with pytest.raises(CompromisedPasswordCheckUnavailableError):
        await checker.is_compromised("any-password")


@pytest.mark.anyio
async def test_pwned_password_response_decode_error_fails_closed(monkeypatch) -> None:
    class FakeResponse:
        status_code = 200

        @property
        def text(self) -> str:
            raise httpx.DecodingError("malformed response")

    class FakeClient:
        def __init__(self, **_kwargs) -> None:
            pass

        async def __aenter__(self):
            return self

        async def __aexit__(self, *_args) -> None:
            return None

        async def get(self, *_args, **_kwargs):
            return FakeResponse()

    monkeypatch.setattr(
        "src.modules.identity.infrastructure.compromised_password.httpx.AsyncClient",
        FakeClient,
    )
    checker = PwnedPasswordsChecker(base_url="https://example.test/range/")
    with pytest.raises(CompromisedPasswordCheckUnavailableError):
        await checker.is_compromised("any-password")


@pytest.mark.anyio
async def test_pwned_password_malformed_response_fails_closed() -> None:
    async def handler(_request: httpx.Request) -> httpx.Response:
        return httpx.Response(200, text="malformed-provider-output")

    checker = PwnedPasswordsChecker(
        base_url="https://example.test/range/",
        transport=httpx.MockTransport(handler),
    )
    with pytest.raises(CompromisedPasswordCheckUnavailableError):
        await checker.is_compromised("any-password")


def test_security_events_never_render_password_or_token_values() -> None:
    output = StringIO()
    configure_logging("production", stream=output)

    sentinel_password = "SENTINEL_PASSWORD_VALUE"
    sentinel_access_token = "SENTINEL_ACCESS_TOKEN_VALUE"
    sentinel_refresh_token = "SENTINEL_REFRESH_TOKEN_VALUE"
    sentinel_cookie = "SENTINEL_COOKIE_VALUE"
    sentinel_csrf = "SENTINEL_CSRF_VALUE"

    class FailingAuth:
        async def login(
            self, _identifier: str, _password: str, _ip: str, _device: Device
        ) -> None:
            raise InvalidCredentialsError()

    try:
        asyncio.run(
            login(
                request=_request("127.0.0.1"),
                body=LoginRequest(
                    identifier="user@example.com",
                    password=sentinel_password,
                ),
                response=Response(),
                auth=FailingAuth(),
            )
        )
    except HTTPException:
        pass

    csrf_request = Request(
        {
            "type": "http",
            "headers": [
                (b"origin", b"evil.example"),
                (b"x-csrf-token", sentinel_csrf.encode()),
                (b"cookie", f"cubiland_csrf={sentinel_cookie}".encode()),
                (b"cookie", f"cubiland_refresh={sentinel_refresh_token}".encode()),
            ],
            "client": ("127.0.0.1", 1234),
        }
    )
    try:
        asyncio.run(validate_cookie_request(csrf_request))
    except Exception:
        pass

    rendered = output.getvalue()
    for sentinel in (
        sentinel_password,
        sentinel_access_token,
        sentinel_refresh_token,
        sentinel_cookie,
        sentinel_csrf,
    ):
        assert sentinel not in rendered
