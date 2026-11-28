"""Tests for configuration validation related to database provisioning."""

import pytest
from pydantic import ValidationError

from src.core.config import Settings


def _settings(**values: object) -> Settings:
    return Settings.model_validate(values)


class TestTestDatabaseUrlValidation:
    """Tests for TEST_DATABASE_URL validation in Settings."""

    def test_accepts_valid_test_database_url(self) -> None:
        """Test that a valid TEST_DATABASE_URL is accepted."""
        settings = _settings(
            database_url="postgresql+asyncpg://user@localhost/cubiland",
            test_database_url="postgresql+asyncpg://user@localhost/cubiland_test",
        )
        assert settings.test_database_url is not None

    def test_accepts_none_test_database_url(self) -> None:
        """Test that None is accepted for TEST_DATABASE_URL."""
        settings = _settings(
            database_url="postgresql+asyncpg://user@localhost/cubiland",
            test_database_url=None,
        )
        assert settings.test_database_url is None

    def test_rejects_non_asyncpg_driver(self) -> None:
        """Test that non-asyncpg drivers are rejected."""
        with pytest.raises(ValidationError, match="asyncpg driver"):
            _settings(
                database_url="postgresql+asyncpg://user@localhost/cubiland",
                test_database_url="postgresql://user@localhost/cubiland_test",
            )

    def test_rejects_non_test_database_name(self) -> None:
        """Test that database names other than cubiland_test are rejected."""
        with pytest.raises(ValidationError, match="cubiland_test"):
            _settings(
                database_url="postgresql+asyncpg://user@localhost/cubiland",
                test_database_url="postgresql+asyncpg://user@localhost/cubiland",
            )

        with pytest.raises(ValidationError, match="cubiland_test"):
            _settings(
                database_url="postgresql+asyncpg://user@localhost/cubiland",
                test_database_url="postgresql+asyncpg://user@localhost/other_db",
            )

    def test_rejects_non_local_hostname(self) -> None:
        """Test that non-local hostnames are rejected."""
        with pytest.raises(ValidationError, match="allowed local hosts"):
            _settings(
                database_url="postgresql+asyncpg://user@localhost/cubiland",
                test_database_url="postgresql+asyncpg://user@db.example.com/cubiland_test",
            )

    def test_accepts_allowed_hostnames(self) -> None:
        """Test that allowed hostnames are accepted."""
        # Test with explicit hostnames that have proper URL structure
        settings = _settings(
            database_url="postgresql+asyncpg://user@localhost/cubiland",
            test_database_url="postgresql+asyncpg://user@localhost/cubiland_test",
        )
        assert settings.test_database_url is not None

        settings = _settings(
            database_url="postgresql+asyncpg://user@127.0.0.1/cubiland",
            test_database_url="postgresql+asyncpg://user@127.0.0.1/cubiland_test",
        )
        assert settings.test_database_url is not None

    def test_rejects_missing_hostname(self) -> None:
        """Test that URLs without a hostname are rejected."""
        with pytest.raises(ValidationError, match="explicitly allowed local hosts"):
            _settings(
                database_url="postgresql+asyncpg://user@localhost/cubiland",
                test_database_url="postgresql+asyncpg://user@/cubiland_test",
            )

    def test_rejects_invalid_url_format(self) -> None:
        """Test that invalid URL formats are rejected."""
        with pytest.raises(ValidationError, match="valid PostgreSQL async URL"):
            _settings(
                database_url="postgresql+asyncpg://user@localhost/cubiland",
                test_database_url="not-a-valid-url",
            )

    def test_rejects_test_database_matching_application_database(self) -> None:
        with pytest.raises(ValidationError, match="must not target the application"):
            _settings(
                database_url="postgresql+asyncpg://user@localhost/cubiland_test",
                test_database_url="postgresql+asyncpg://user@localhost/cubiland_test",
            )
