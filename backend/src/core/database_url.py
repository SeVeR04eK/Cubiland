"""Shared validation for application and test database URLs."""

from sqlalchemy.engine import URL, make_url
from sqlalchemy.exc import ArgumentError

ALLOWED_TEST_DATABASE_HOSTS = frozenset(
    {"localhost", "127.0.0.1", "::1", "db", "postgres"}
)

# Query parameters that can override connection-target fields and must be rejected
# for the test database URL. These parameters can change the effective connection
# identity without being visible in the parsed URL components.
_TEST_DATABASE_QUERY_PARAMETERS_BLACKLIST = frozenset(
    {
        "host",  # Overrides the hostname connection target
        "hostaddr",  # Overrides the hostname connection target
        "port",  # Overrides the port connection target
        "database",  # Overrides the database name
        "dbname",  # Alias that overrides the database name
        "password",  # Can change authentication
        "user",  # Can change the user
        "schema",  # Can override search path
        "service",  # Can load connection targets from a service definition
        "servicefile",  # Can redirect service lookup
    }
)
_ASYNCPG_INTEGER_PARAMETERS = frozenset(
    {"statement_cache_size", "max_cacheable_statement_size"}
)
_ASYNCPG_FLOAT_PARAMETERS = frozenset(
    {"timeout", "command_timeout", "max_cached_statement_lifetime"}
)
_ASYNCPG_BOOLEAN_PARAMETERS = frozenset({"direct_tls"})
_ASYNCPG_STRING_PARAMETERS = frozenset(
    {
        "target_session_attrs",
        "krbsrvname",
        "gsslib",
        "passfile",
        "service",
        "servicefile",
    }
)
_SSL_MODES = {"disable", "prefer", "allow", "require", "verify-ca", "verify-full"}


def normalize_asyncpg_connect_args(url: URL) -> dict[str, object]:
    """Normalize supported asyncpg query options to connect keyword arguments."""
    parameters: dict[str, object] = {}
    for key, raw_value in url.query.items():
        if isinstance(raw_value, tuple):
            raise ValueError(
                f"Multiple values for asyncpg connection parameter '{key}' "
                "are not supported."
            )

        if key == "sslmode":
            if raw_value not in _SSL_MODES:
                raise ValueError("Unsupported sslmode value in database URL.")
            parameters["ssl"] = raw_value
            continue

        if key == "ssl":
            if raw_value.lower() in {"true", "false"}:
                parameters["ssl"] = raw_value.lower() == "true"
            elif raw_value in _SSL_MODES:
                parameters["ssl"] = raw_value
            else:
                raise ValueError("Unsupported ssl value in database URL.")
            continue

        if (
            key not in _ASYNCPG_INTEGER_PARAMETERS
            and key not in _ASYNCPG_FLOAT_PARAMETERS
            and key not in _ASYNCPG_BOOLEAN_PARAMETERS
            and key not in _ASYNCPG_STRING_PARAMETERS
        ):
            raise ValueError(f"Unsupported asyncpg connection parameter '{key}'.")

        try:
            if key in _ASYNCPG_INTEGER_PARAMETERS:
                parameters[key] = int(raw_value)
            elif key in _ASYNCPG_FLOAT_PARAMETERS:
                parameters[key] = float(raw_value)
            elif key in _ASYNCPG_BOOLEAN_PARAMETERS:
                normalized = raw_value.lower()
                if normalized not in {"true", "false"}:
                    raise ValueError
                parameters[key] = normalized == "true"
            else:
                parameters[key] = raw_value
        except ValueError:
            raise ValueError(
                f"Invalid value for asyncpg connection parameter '{key}'."
            ) from None

    return parameters


def _check_test_database_query_parameters(test_url: URL) -> None:
    """Reject query parameters that can override connection-target fields.

    Ensures the effective connection target cannot differ from the validated
    test database URL. Only supported asyncpg connection options are allowed.
    """
    query_keys = set(test_url.query.keys())
    overridden_params = query_keys & _TEST_DATABASE_QUERY_PARAMETERS_BLACKLIST
    if overridden_params:
        raise ValueError(
            f"TEST_DATABASE_URL must not contain connection-target overriding "
            f"query parameters: {', '.join(sorted(overridden_params))}."
        )

    try:
        normalize_asyncpg_connect_args(test_url)
    except ValueError as e:
        raise ValueError(f"Invalid TEST_DATABASE_URL query parameters: {e}") from e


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

    # Reject query parameters that can override connection-target fields
    _check_test_database_query_parameters(test_url)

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
