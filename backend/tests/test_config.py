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
        "JWT_SECRET_KEY": "s" * 32,
        "REDIS_URL": "redis://redis:6379/0",
        "TRUSTED_PROXY_IPS": "127.0.0.1",
        "LOGIN_ABUSE_HMAC_KEY": "test-login-abuse-hmac-key",
        "CORS_ORIGINS": "https://cubiland.example",
    }
    with patch.dict(os.environ, environment, clear=True):
        settings = _settings_from_env_file(None)

    assert settings.environment == "production"
    assert settings.cors_origin_list == ["https://cubiland.example"]
    assert settings.jwt_secret_key is not None
    assert settings.jwt_secret_key.get_secret_value() == "s" * 32


def test_project_root_resolves_from_the_moved_core_module() -> None:
    repository_root = Path(__file__).resolve().parents[2]
    expected_root = (
        repository_root
        if (repository_root / ".env.example").is_file()
        else repository_root / "backend"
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
    }
    with patch.dict(os.environ, environment, clear=True):
        with pytest.raises(
            ValidationError,
            match="TRUSTED_PROXY_IPS must be explicitly configured",
        ):
            _settings_from_env_file(None)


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
