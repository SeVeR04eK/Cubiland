import httpx
import pytest
from pydantic import SecretStr
from structlog.testing import capture_logs

from src.core.config import Settings
from src.modules.identity.application.exceptions import EmailDeliveryError
from src.modules.identity.infrastructure.email_provider import (
    ConsoleEmailProvider,
    ResendEmailProvider,
    build_email_provider,
)


@pytest.mark.anyio
async def test_console_provider_prints_sensitive_development_email(
    capsys: pytest.CaptureFixture[str],
) -> None:
    provider = ConsoleEmailProvider()

    await provider.send(
        recipient="player@example.test",
        subject="Verify your email",
        body='POST http://localhost:8000/api/v1/auth/verify-email\n{"token": "token"}',
    )

    output = capsys.readouterr().out
    assert "DEVELOPMENT EMAIL (SENSITIVE)" in output
    assert "player@example.test" in output
    assert '{"token": "token"}' in output


@pytest.mark.anyio
async def test_console_provider_reports_output_failure_without_sensitive_details(
    monkeypatch,
) -> None:
    def fail_write(*_args, **_kwargs) -> None:
        raise OSError("recipient@example.test raw-token")

    monkeypatch.setattr(ConsoleEmailProvider, "_write_email", fail_write)

    with capture_logs() as events:
        with pytest.raises(EmailDeliveryError) as error:
            await ConsoleEmailProvider().send(
                "recipient@example.test",
                "Verify",
                '{"token": "raw-token"}',
            )

    assert str(error.value) == ""
    event = next(
        event for event in events if event["event"] == "email_provider_delivery_failed"
    )
    assert event["provider"] == "console"
    assert event["error_type"] == "OSError"
    assert "recipient@example.test" not in str(event)
    assert "raw-token" not in str(event)


def test_provider_factory_rejects_console_in_production() -> None:
    config = Settings.model_validate(
        {
            "database_url": "postgresql+asyncpg://localhost:5432/cubiland",
            "environment": "development",
            "email_provider": "console",
        }
    )
    object.__setattr__(config, "environment", "production")

    with pytest.raises(ValueError, match="available only in development"):
        build_email_provider(config)


def test_provider_factory_selects_resend_for_production() -> None:
    config = Settings(
        _env_file=None,
        database_url="postgresql+asyncpg://localhost:5432/cubiland",
        environment="production",
        email_provider="resend",
        resend_api_key="configured-secret",
        email_from="Cubiland <noreply@example.test>",
        email_outbox_encryption_key="test-outbox-encryption-key-" * 2,
        api_base_url="https://api.example.test",
        jwt_secret_key="s" * 32,
        redis_url="redis://localhost:6379/0",
        trusted_proxy_ips="127.0.0.1",
        login_abuse_hmac_key="configured-login-secret",
    )

    assert isinstance(build_email_provider(config), ResendEmailProvider)


@pytest.mark.anyio
async def test_resend_provider_sends_configured_email(monkeypatch) -> None:
    calls = {}

    class FakeResponse:
        def raise_for_status(self) -> None:
            return None

    class FakeClient:
        def __init__(self, *, timeout: float) -> None:
            calls["timeout"] = timeout

        async def __aenter__(self):
            return self

        async def __aexit__(self, *_args) -> None:
            return None

        async def post(self, url, *, headers, json):
            calls.update(url=url, headers=headers, json=json)
            return FakeResponse()

    monkeypatch.setattr(
        "src.modules.identity.infrastructure.email_provider.httpx.AsyncClient",
        FakeClient,
    )
    provider = ResendEmailProvider(
        SecretStr("resend-secret"),
        "Cubiland <noreply@example.test>",
    )

    await provider.send("player@example.test", "Verify", "Token body")

    assert calls["url"] == "https://api.resend.com/emails"
    assert calls["headers"]["Authorization"] == "Bearer resend-secret"
    assert calls["json"] == {
        "from": "Cubiland <noreply@example.test>",
        "to": ["player@example.test"],
        "subject": "Verify",
        "text": "Token body",
    }


@pytest.mark.anyio
async def test_resend_provider_hides_provider_error_details(monkeypatch) -> None:
    class FakeResponse:
        def raise_for_status(self) -> None:
            request = httpx.Request("POST", "https://api.resend.com/emails")
            response = httpx.Response(
                500,
                request=request,
                text="sensitive provider response and recipient@example.test",
            )
            raise httpx.HTTPStatusError(
                "provider response contains secret details",
                request=request,
                response=response,
            )

    class FakeClient:
        def __init__(self, *, timeout: float) -> None:
            pass

        async def __aenter__(self):
            return self

        async def __aexit__(self, *_args) -> None:
            return None

        async def post(self, *_args, **_kwargs):
            return FakeResponse()

    monkeypatch.setattr(
        "src.modules.identity.infrastructure.email_provider.httpx.AsyncClient",
        FakeClient,
    )
    provider = ResendEmailProvider(
        SecretStr("resend-secret"),
        "noreply@example.test",
    )

    with capture_logs() as events:
        with pytest.raises(EmailDeliveryError) as error:
            await provider.send("recipient@example.test", "Verify", "raw-token")

    assert str(error.value) == ""
    event = next(
        event for event in events if event["event"] == "email_provider_delivery_failed"
    )
    assert event["provider"] == "resend"
    assert event["error_type"] == "HTTPStatusError"
    assert "recipient" not in event
    assert "raw-token" not in str(event)
    assert "sensitive provider response" not in str(event)
