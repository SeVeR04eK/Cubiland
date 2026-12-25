import os
from pathlib import Path
from unittest.mock import patch

import pytest
from pydantic import ValidationError

from src.core.config import PROJECT_ROOT, Settings


def _settings_from_env_file(env_file: Path | None) -> Settings:
    return Settings(_env_file=env_file)  # type: ignore[call-arg]


def test_environment_variables_override_defaults() -> None:
    environment = {
        "DATABASE_URL": ("postgresql+asyncpg://user:password@localhost:5432/cubiland"),
        "ENVIRONMENT": "production",
        "CELERY_BROKER_URL": "amqp://cubiland:secret@localhost:5672//",
        "EMAIL_PROVIDER": "resend",
        "RESEND_API_KEY": "test-resend-key",
        "EMAIL_FROM": "noreply@cubiland.example",
        "EMAIL_OUTBOX_ENCRYPTION_KEY": "test-outbox-encryption-key-" * 2,
        "API_BASE_URL": "https://api.cubiland.example",
        "JWT_SECRET_KEY": "s" * 32,
        "REDIS_URL": "redis://redis:6379/0",
        "TRUSTED_PROXY_IPS": "127.0.0.1",
        "LOGIN_ABUSE_HMAC_KEY": "test-login-abuse-hmac-key",
        "CORS_ORIGINS": "https://cubiland.example",
        "FRONTEND_URL": "https://cubiland.example",
    }
    with patch.dict(os.environ, environment, clear=True):
        settings = _settings_from_env_file(None)

    assert settings.environment == "production"
    assert settings.cors_origin_list == ["https://cubiland.example"]
    assert settings.jwt_secret_key is not None
    assert settings.jwt_secret_key.get_secret_value() == "s" * 32


def test_project_root_resolves_from_the_moved_core_module() -> None:
    backend_root = Path(__file__).resolve().parents[3]
    repository_root = backend_root.parent
    expected_root = (
        repository_root
        if (repository_root / ".env.example").is_file()
        else backend_root
    )

    assert PROJECT_ROOT == expected_root


def test_settings_load_from_env_file(tmp_path: Path) -> None:
    env_file = tmp_path / ".env"
    env_file.write_text(
        "DATABASE_URL="
        "postgresql+asyncpg://user:password@localhost:5432/cubiland\n"
        "CORS_ORIGINS=https://cubiland.example\n",
        encoding="utf-8",
    )
    with patch.dict(os.environ, {}, clear=True):
        settings = _settings_from_env_file(env_file)

    assert settings.cors_origin_list == ["https://cubiland.example"]


def test_database_url_is_required() -> None:
    with patch.dict(os.environ, {}, clear=True):
        with pytest.raises(ValidationError):
            _settings_from_env_file(None)


def test_console_email_provider_is_development_only() -> None:
    settings = Settings.model_validate(
        {
            "database_url": "postgresql+asyncpg://localhost:5432/cubiland",
            "environment": "development",
            "email_provider": "console",
        }
    )
    assert settings.email_provider == "console"

    with pytest.raises(ValidationError, match="available only in development"):
        Settings.model_validate(
            {
                "database_url": "postgresql+asyncpg://localhost:5432/cubiland",
                "environment": "production",
                "email_provider": "console",
                "email_outbox_encryption_key": "test-outbox-encryption-key-" * 2,
                "jwt_secret_key": "s" * 32,
                "redis_url": "redis://localhost:6379/0",
                "trusted_proxy_ips": "127.0.0.1",
                "login_abuse_hmac_key": "production-secret",
            }
        )


def test_resend_provider_requires_explicit_credentials() -> None:
    environment = {
        "DATABASE_URL": "postgresql+asyncpg://localhost:5432/cubiland",
        "ENVIRONMENT": "production",
        "EMAIL_PROVIDER": "resend",
        "EMAIL_FROM": "noreply@cubiland.example",
        "EMAIL_OUTBOX_ENCRYPTION_KEY": "test-outbox-encryption-key-" * 2,
        "API_BASE_URL": "https://api.cubiland.example",
        "FRONTEND_URL": "https://cubiland.example",
        "JWT_SECRET_KEY": "s" * 32,
        "REDIS_URL": "redis://localhost:6379/0",
        "TRUSTED_PROXY_IPS": "127.0.0.1",
        "LOGIN_ABUSE_HMAC_KEY": "production-secret",
    }
    with patch.dict(os.environ, environment, clear=True):
        with pytest.raises(ValidationError, match="RESEND_API_KEY"):
            _settings_from_env_file(None)


_VALID_PRODUCTION_SETTINGS = {
    "database_url": "postgresql+asyncpg://localhost:5432/cubiland",
    "environment": "production",
    "email_provider": "resend",
    "resend_api_key": "re_configured_key",
    "email_from": "noreply@cubiland.example",
    "email_outbox_encryption_key": "test-outbox-encryption-key-" * 2,
    "api_base_url": "https://api.cubiland.example",
    "frontend_url": "https://cubiland.example",
    "cors_origins": "https://cubiland.example",
    "jwt_secret_key": "s" * 32,
    "redis_url": "redis://localhost:6379/0",
    "trusted_proxy_ips": "127.0.0.1",
    "login_abuse_hmac_key": "production-secret",
    "celery_broker_url": "amqp://cubiland:secret@localhost:5672//",
}


def test_valid_production_settings_baseline_is_accepted() -> None:
    settings = Settings.model_validate(_VALID_PRODUCTION_SETTINGS)

    assert settings.environment == "production"


@pytest.mark.parametrize(
    ("field", "env_name"),
    [
        ("login_abuse_hmac_key", "LOGIN_ABUSE_HMAC_KEY"),
        ("redis_url", "REDIS_URL"),
        ("celery_broker_url", "CELERY_BROKER_URL"),
    ],
)
@pytest.mark.parametrize("blank_value", ["", "   "])
def test_production_rejects_blank_required_secrets(
    field: str,
    env_name: str,
    blank_value: str,
) -> None:
    with pytest.raises(ValidationError, match=env_name):
        Settings.model_validate(
            {**_VALID_PRODUCTION_SETTINGS, field: blank_value},
        )


def test_development_allows_blank_login_abuse_hmac_key() -> None:
    settings = Settings.model_validate(
        {
            "database_url": "postgresql+asyncpg://localhost:5432/cubiland",
            "login_abuse_hmac_key": "",
        }
    )

    assert settings.environment == "development"


def test_invalid_email_provider_is_rejected() -> None:
    with pytest.raises(ValidationError):
        Settings.model_validate(
            {
                "database_url": "postgresql+asyncpg://localhost:5432/cubiland",
                "email_provider": "smtp",
            }
        )


def test_database_url_requires_async_postgresql() -> None:
    with patch.dict(
        os.environ,
        {"DATABASE_URL": "sqlite:///cubiland.db"},
        clear=True,
    ):
        with pytest.raises(ValidationError):
            _settings_from_env_file(None)


def test_production_requires_a_configured_jwt_secret() -> None:
    environment = {
        "DATABASE_URL": ("postgresql+asyncpg://user:password@localhost:5432/cubiland"),
        "ENVIRONMENT": "production",
    }
    with patch.dict(os.environ, environment, clear=True):
        with pytest.raises(ValidationError):
            _settings_from_env_file(None)


def test_production_requires_explicit_trusted_proxy_ips() -> None:
    environment = {
        "DATABASE_URL": "postgresql+asyncpg://localhost:5432/cubiland",
        "ENVIRONMENT": "production",
        "JWT_SECRET_KEY": "s" * 32,
        "REDIS_URL": "redis://redis:6379/0",
        "EMAIL_PROVIDER": "resend",
        "RESEND_API_KEY": "test-resend-key",
        "EMAIL_FROM": "noreply@cubiland.example",
        "EMAIL_OUTBOX_ENCRYPTION_KEY": "test-outbox-encryption-key-" * 2,
        "API_BASE_URL": "https://api.cubiland.example",
        "FRONTEND_URL": "https://cubiland.example",
        "CORS_ORIGINS": "https://cubiland.example",
    }
    with patch.dict(os.environ, environment, clear=True):
        with pytest.raises(
            ValidationError,
            match="TRUSTED_PROXY_IPS must be explicitly configured",
        ):
            _settings_from_env_file(None)


def test_api_base_url_accepts_and_normalizes_development_http_origin() -> None:
    config = Settings(
        _env_file=None,
        database_url="postgresql+asyncpg://localhost:5432/cubiland",
        api_base_url="http://api.cubiland.test/",
    )

    assert config.api_base_url == "http://api.cubiland.test"


@pytest.mark.parametrize(
    ("api_base_url", "expected"),
    [
        ("https://api.cubiland.example", "https://api.cubiland.example"),
        ("https://api.cubiland.example/", "https://api.cubiland.example"),
    ],
)
def test_api_base_url_accepts_production_https_origin(
    api_base_url: str,
    expected: str,
) -> None:
    config = Settings(
        _env_file=None,
        database_url="postgresql+asyncpg://localhost:5432/cubiland",
        environment="production",
        celery_broker_url="amqp://cubiland:secret@localhost:5672//",
        email_provider="resend",
        resend_api_key="test-resend-key",
        email_from="noreply@cubiland.example",
        email_outbox_encryption_key="test-outbox-encryption-key-" * 2,
        api_base_url=api_base_url,
        frontend_url="https://cubiland.example",
        cors_origins="https://cubiland.example",
        jwt_secret_key="s" * 32,
        redis_url="redis://localhost:6379/0",
        trusted_proxy_ips="127.0.0.1",
        login_abuse_hmac_key="test-login-abuse-hmac-key",
    )

    assert config.api_base_url == expected


@pytest.mark.parametrize(
    "api_base_url",
    [
        "ftp://api.cubiland.example",
        "https://api.cubiland.example/v1",
        "https://api.cubiland.example?query=1",
        "https://api.cubiland.example?",
        "https://api.cubiland.example#fragment",
        "https://api.cubiland.example#",
        "https://user:password@api.cubiland.example",
        "https://api.cubiland.example:99999",
    ],
)
def test_api_base_url_rejects_non_origin_values(api_base_url: str) -> None:
    with pytest.raises(ValidationError, match="API_BASE_URL"):
        Settings(
            _env_file=None,
            database_url="postgresql+asyncpg://localhost:5432/cubiland",
            api_base_url=api_base_url,
        )


def test_frontend_url_accepts_and_normalizes_http_origin() -> None:
    config = Settings(
        _env_file=None,
        database_url="postgresql+asyncpg://localhost:5432/cubiland",
        frontend_url="http://cubiland.test/",
    )

    assert config.frontend_url == "http://cubiland.test"


@pytest.mark.parametrize(
    "frontend_url",
    [
        "ftp://cubiland.example",
        "https://cubiland.example/reset",
        "https://cubiland.example?query=1",
        "https://user@cubiland.example",
        "https://cubiland.example:99999",
    ],
)
def test_frontend_url_rejects_non_origin_values(frontend_url: str) -> None:
    with pytest.raises(ValidationError, match="FRONTEND_URL"):
        Settings(
            _env_file=None,
            database_url="postgresql+asyncpg://localhost:5432/cubiland",
            frontend_url=frontend_url,
        )


def test_production_requires_an_explicit_https_frontend_url() -> None:
    environment = {
        "DATABASE_URL": "postgresql+asyncpg://localhost:5432/cubiland",
        "ENVIRONMENT": "production",
        "EMAIL_PROVIDER": "resend",
        "RESEND_API_KEY": "test-resend-key",
        "EMAIL_FROM": "noreply@cubiland.example",
        "EMAIL_OUTBOX_ENCRYPTION_KEY": "test-outbox-encryption-key-" * 2,
        "API_BASE_URL": "https://api.cubiland.example",
        "JWT_SECRET_KEY": "s" * 32,
        "REDIS_URL": "redis://redis:6379/0",
        "TRUSTED_PROXY_IPS": "127.0.0.1",
        "LOGIN_ABUSE_HMAC_KEY": "test-login-abuse-hmac-key",
    }
    with patch.dict(os.environ, environment, clear=True):
        with pytest.raises(ValidationError, match="FRONTEND_URL"):
            _settings_from_env_file(None)


def test_production_requires_explicit_cors_origins() -> None:
    # Without a value, the default for development would be used.
    environment = {
        name.upper(): value
        for name, value in _VALID_PRODUCTION_SETTINGS.items()
        if name != "cors_origins"
    }
    with patch.dict(os.environ, environment, clear=True):
        with pytest.raises(ValidationError, match="CORS_ORIGINS must be explicitly"):
            _settings_from_env_file(None)


@pytest.mark.parametrize(
    ("cors_origins", "message"),
    [
        ("", "CORS_ORIGINS must be explicitly"),
        ("   ", "CORS_ORIGINS must be explicitly"),
        ("http://cubiland.example", "only HTTPS origins"),
        ("https://cubiland.example,http://localhost:3000", "only HTTPS origins"),
        ("https://other.example", "the origin of FRONTEND_URL"),
        ("https://www.cubiland.example", "the origin of FRONTEND_URL"),
        ("https://cubiland.example:8443", "the origin of FRONTEND_URL"),
        # Browsers send neither capitals nor the default port.
        ("https://Cubiland.example", "the origin of FRONTEND_URL"),
        ("https://cubiland.example:443", "the origin of FRONTEND_URL"),
    ],
)
def test_production_rejects_cors_origins_that_cannot_work(
    cors_origins: str,
    message: str,
) -> None:
    with pytest.raises(ValidationError, match=message):
        Settings.model_validate(
            {**_VALID_PRODUCTION_SETTINGS, "cors_origins": cors_origins},
        )


@pytest.mark.parametrize(
    ("frontend_url", "cors_origins"),
    [
        ("https://cubiland.example/", "https://cubiland.example"),
        ("https://Cubiland.example:443", "https://cubiland.example"),
        ("https://cubiland.example:0443", "https://cubiland.example"),
        ("https://cubiland.example:8443", "https://cubiland.example:8443"),
        ("https://bücher.example", "https://xn--bcher-kva.example"),
        (
            "https://cubiland.example",
            "https://www.cubiland.example, https://cubiland.example",
        ),
    ],
)
def test_production_accepts_the_origin_that_browsers_send(
    frontend_url: str,
    cors_origins: str,
) -> None:
    settings = Settings.model_validate(
        {
            **_VALID_PRODUCTION_SETTINGS,
            "frontend_url": frontend_url,
            "cors_origins": cors_origins,
        }
    )

    assert settings.environment == "production"


def test_development_keeps_its_default_cors_origins() -> None:
    environment = {
        "DATABASE_URL": "postgresql+asyncpg://user:password@localhost:5432/cubiland",
    }
    with patch.dict(os.environ, environment, clear=True):
        settings = _settings_from_env_file(None)

    assert settings.cors_origin_list == [
        "http://localhost:3000",
        "http://localhost:5173",
    ]


def test_empty_cors_origins_disable_cors() -> None:
    environment = {
        "DATABASE_URL": ("postgresql+asyncpg://user:password@localhost:5432/cubiland"),
        "CORS_ORIGINS": "",
    }
    with patch.dict(os.environ, environment, clear=True):
        settings = _settings_from_env_file(None)

    assert settings.cors_origin_list == []


@pytest.mark.parametrize(
    "trusted_proxy_ips",
    [
        "not-an-ip",
        "127.0.0.1,",
        "127.0.0.1,example.com",
    ],
)
def test_trusted_proxy_ips_reject_invalid_values(trusted_proxy_ips: str) -> None:
    environment = {
        "DATABASE_URL": "postgresql+asyncpg://localhost:5432/cubiland",
        "TRUSTED_PROXY_IPS": trusted_proxy_ips,
    }
    with patch.dict(os.environ, environment, clear=True):
        with pytest.raises(ValidationError, match="TRUSTED_PROXY_IPS"):
            _settings_from_env_file(None)


def test_trusted_proxy_ips_accept_explicit_networks() -> None:
    environment = {
        "DATABASE_URL": "postgresql+asyncpg://localhost:5432/cubiland",
        "TRUSTED_PROXY_IPS": "127.0.0.1,10.0.0.0/8",
    }
    with patch.dict(os.environ, environment, clear=True):
        settings = _settings_from_env_file(None)

    assert settings.trusted_proxy_ips == "127.0.0.1,10.0.0.0/8"


@pytest.mark.parametrize(
    "provider_url",
    [
        "http://api.pwnedpasswords.com/range/",
        "https://user@example.com/range/",
        "https://example.com/range/?query=1",
        "https://example.com/range",
    ],
)
def test_compromised_password_provider_url_is_restricted(
    provider_url: str,
) -> None:
    environment = {
        "DATABASE_URL": "postgresql+asyncpg://localhost:5432/cubiland",
        "COMPROMISED_PASSWORD_API_URL": provider_url,
    }
    with patch.dict(os.environ, environment, clear=True):
        with pytest.raises(
            ValidationError,
            match="COMPROMISED_PASSWORD_API_URL",
        ):
            _settings_from_env_file(None)


@pytest.mark.parametrize(
    "cors_origin",
    [
        "https://example.com/path",
        "https://example.com?query=1",
        "https://example.com?",
        "https://example.com#fragment",
        "https://example.com#",
        "https://user@example.com",
    ],
)
def test_cors_origins_reject_non_origin_components(cors_origin: str) -> None:
    environment = {
        "DATABASE_URL": "postgresql+asyncpg://localhost:5432/cubiland",
        "CORS_ORIGINS": cors_origin,
    }
    with patch.dict(os.environ, environment, clear=True):
        with pytest.raises(ValidationError):
            _settings_from_env_file(None)


def test_validation_errors_hide_input_values() -> None:
    secret_url = "postgresql://user:secret-value@localhost:5432/cubiland"
    with patch.dict(
        os.environ,
        {"DATABASE_URL": secret_url, "CORS_ORIGINS": ""},
        clear=True,
    ):
        with pytest.raises(ValidationError) as error:
            _settings_from_env_file(None)

    assert secret_url not in str(error.value)
    assert "secret-value" not in str(error.value)
