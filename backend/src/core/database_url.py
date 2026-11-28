"""Shared validation for application and test database URLs."""

from sqlalchemy.engine import URL, make_url
from sqlalchemy.exc import ArgumentError

ALLOWED_TEST_DATABASE_HOSTS = frozenset(
    {"localhost", "127.0.0.1", "::1", "db", "postgres"}
)


def validate_test_database_url(
    value: str | URL,
    application_database_url: str | URL | None = None,
) -> URL:
    """Validate the dedicated local PostgreSQL test database URL."""
    try:
        test_url = make_url(value) if isinstance(value, str) else value
    except (ArgumentError, ValueError):  # fmt: skip
        raise ValueError(
            "TEST_DATABASE_URL must be a valid PostgreSQL async URL."
        ) from None

    if test_url.drivername != "postgresql+asyncpg":
        raise ValueError("TEST_DATABASE_URL must use the postgresql+asyncpg driver.")

    if test_url.database != "cubiland_test":
        raise ValueError("TEST_DATABASE_URL must target the 'cubiland_test' database.")

    if test_url.host not in ALLOWED_TEST_DATABASE_HOSTS:
        raise ValueError(
            "TEST_DATABASE_URL hostname must be one of the explicitly allowed "
            "local hosts."
        )

    if application_database_url is not None:
        try:
            application_url = (
                make_url(application_database_url)
                if isinstance(application_database_url, str)
                else application_database_url
            )
        except (ArgumentError, ValueError):  # fmt: skip
            raise ValueError("DATABASE_URL must be a valid database URL.") from None

        if test_url.database == application_url.database:
            raise ValueError(
                "TEST_DATABASE_URL must not target the application database."
            )

    return test_url
