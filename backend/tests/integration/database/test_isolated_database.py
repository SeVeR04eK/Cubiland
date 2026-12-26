"""The tests must never touch a database that is not theirs."""

from unittest.mock import Mock

import pytest

from src.core.database_url import normalize_asyncpg_connect_args
from tests.integration import isolated_database
from tests.integration.isolated_database import (
    checked_database_url,
    create_isolated_engine,
)


def test_database_url_guard_requires_explicit_test_database() -> None:
    """Test that missing TEST_DATABASE_URL is rejected."""
    with pytest.raises(RuntimeError, match="dedicated local test database"):
        checked_database_url(
            None,
            "postgresql+asyncpg://user@localhost/cubiland",
        )


@pytest.mark.parametrize(
    "test_url",
    [
        "postgresql+asyncpg://localhost/cubiland",
        "postgresql+asyncpg://localhost/cubiland_dev_test",
        "postgresql+asyncpg://db.example.com/cubiland_test",
        "postgresql://localhost/cubiland_test",
    ],
)
def test_database_url_guard_rejects_non_test_or_non_local_targets(
    test_url: str,
) -> None:
    """Test that invalid test database URLs are rejected."""
    with pytest.raises(RuntimeError):
        checked_database_url(
            test_url,
            "postgresql+asyncpg://user@localhost/cubiland",
        )


def test_database_url_guard_rejects_application_database() -> None:
    """Test that using the application database for tests is rejected."""
    test_url = "postgresql+asyncpg://localhost/cubiland_test"

    with pytest.raises(RuntimeError, match="must not target the application database"):
        checked_database_url(test_url, test_url)


def test_database_url_guard_rejects_unsafe_query_parameters() -> None:
    """Test that query parameters cannot override the validated target."""
    override_parameters = (
        "host=attacker.com",
        "hostaddr=127.0.0.2",
        "port=5432",
        "database=other",
        "dbname=other",
        "user=other",
        "password=other",
        "schema=other",
        "service=other",
        "servicefile=/tmp/pg_service.conf",
    )
    for parameter in override_parameters:
        test_url = f"postgresql+asyncpg://localhost/cubiland_test?{parameter}"
        with pytest.raises(
            RuntimeError,
            match="must not contain connection-target overriding",
        ):
            checked_database_url(
                test_url,
                "postgresql+asyncpg://user@localhost/cubiland",
            )


def test_database_url_guard_rejects_unsupported_query_parameters() -> None:
    test_url = "postgresql+asyncpg://localhost/cubiland_test?unknown_option=value"
    with pytest.raises(RuntimeError, match="Unsupported asyncpg connection parameter"):
        checked_database_url(
            test_url,
            "postgresql+asyncpg://user@localhost/cubiland",
        )


def test_database_url_guard_accepts_supported_connection_options() -> None:
    test_url = (
        "postgresql+asyncpg://localhost/cubiland_test"
        "?sslmode=require&timeout=4.5&statement_cache_size=12&direct_tls=true"
    )

    validated_url = checked_database_url(
        test_url,
        "postgresql+asyncpg://user@localhost/cubiland",
    )

    assert normalize_asyncpg_connect_args(validated_url) == {
        "ssl": "require",
        "timeout": 4.5,
        "statement_cache_size": 12,
        "direct_tls": True,
    }


def test_test_engine_normalizes_sslmode_before_engine_creation(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    create_engine = Mock()
    monkeypatch.setattr(isolated_database, "create_async_engine", create_engine)
    test_url = (
        "postgresql+asyncpg://localhost/cubiland_test"
        "?sslmode=require&statement_cache_size=12"
    )

    create_isolated_engine(
        test_url,
        "postgresql+asyncpg://user@localhost/cubiland",
    )

    args, kwargs = create_engine.call_args
    assert args[0].query == {}
    assert kwargs["connect_args"] == {
        "ssl": "require",
        "statement_cache_size": 12,
    }
    assert "sslmode" not in kwargs["connect_args"]


def test_test_engine_rejects_unsafe_url_before_engine_creation(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    create_engine = Mock()
    monkeypatch.setattr(isolated_database, "create_async_engine", create_engine)
    test_url = "postgresql+asyncpg://localhost/cubiland_test?database=other"

    with pytest.raises(RuntimeError, match="connection-target overriding"):
        create_isolated_engine(
            test_url,
            "postgresql+asyncpg://user@localhost/cubiland",
        )

    create_engine.assert_not_called()
