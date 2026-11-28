"""PostgreSQL database provisioning utilities.

This module provides functionality to provision PostgreSQL databases,
specifically for creating the test database. It uses autocommit mode
since CREATE DATABASE cannot run inside a transaction.
"""

from sqlalchemy.engine import URL, make_url
from sqlalchemy.exc import ArgumentError

from src.core.database_url import validate_test_database_url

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


class DatabaseProvisionError(RuntimeError):
    """Raised when database provisioning fails."""


async def provision_test_database(
    admin_url: str | URL,
    test_database_name: str = "cubiland_test",
) -> bool:
    """Provision the test database if it does not exist.

    This function connects to the PostgreSQL server (not a specific database)
    and creates the test database if it doesn't already exist. The operation
    is idempotent - running it multiple times is safe.

    Args:
        admin_url: PostgreSQL connection URL with administrative privileges.
            This should connect to the server (e.g., postgresql+asyncpg://user@host:port)
            or to a maintenance database like 'postgres'. The URL must use the
            asyncpg driver. Can be a string or SQLAlchemy URL object.
        test_database_name: Name of the test database to create. Defaults to 'cubiland_test'.

    Returns:
        True if the database was created, False if it already existed.

    Raises:
        DatabaseProvisionError: If the URL is invalid, the driver is not asyncpg,
            the database name is invalid, or database creation fails.
    """
    # Validate and parse the admin URL
    if isinstance(admin_url, str):
        try:
            admin_parsed = make_url(admin_url)
        except ArgumentError as e:
            raise DatabaseProvisionError(
                "Admin URL must be a valid PostgreSQL URL."
            ) from e
    else:
        admin_parsed = admin_url

    if admin_parsed.drivername != "postgresql+asyncpg":
        raise DatabaseProvisionError(
            "Admin URL must use the postgresql+asyncpg driver."
        )

    if not test_database_name or not test_database_name.replace("_", "").isalnum():
        raise DatabaseProvisionError(
            f"Invalid test database name: '{test_database_name}'. "
            "Name must be alphanumeric with underscores only."
        )

    # Import asyncpg driver for autocommit connection
    try:
        import asyncpg  # type: ignore[import-untyped]
    except ImportError as e:
        raise DatabaseProvisionError(
            "asyncpg package is required for database provisioning."
        ) from e

    # Extract connection parameters directly from SQLAlchemy URL components
    # This preserves URL-encoded special characters in passwords
    host = admin_parsed.host or "localhost"
    port = admin_parsed.port or 5432
    user = admin_parsed.username or "postgres"
    password = admin_parsed.password
    database = admin_parsed.database or "postgres"

    connection_parameters = _asyncpg_query_parameters(admin_parsed)
    connection = None
    try:
        try:
            # CREATE DATABASE cannot run inside a transaction.
            connection = await asyncpg.connect(
                host=host,
                port=port,
                user=user,
                password=password,
                database=database,
                **connection_parameters,
            )

            exists_query = """
                SELECT 1 FROM pg_database
                WHERE datname = $1
            """
            exists = await connection.fetchval(exists_query, test_database_name)

            if exists:
                created = False
            else:
                create_query = f'CREATE DATABASE "{test_database_name}"'
                await connection.execute(create_query)
                created = True
        except asyncpg.DuplicateDatabaseError:
            created = False
        except (asyncpg.PostgresConnectionError, OSError) as e:
            raise DatabaseProvisionError(
                f"Failed to connect to PostgreSQL server: {type(e).__name__}"
            ) from e
        except asyncpg.PostgresError as e:
            raise DatabaseProvisionError(
                f"PostgreSQL error while provisioning database: {type(e).__name__}"
            ) from e
        except Exception as e:
            raise DatabaseProvisionError(
                f"Unexpected error during database provisioning: {type(e).__name__}"
            ) from e
    except BaseException as operation_error:
        if connection is not None:
            try:
                await connection.close()
            except Exception as cleanup_error:
                operation_error.add_note(
                    "Additionally, the PostgreSQL connection failed to close "
                    f"({type(cleanup_error).__name__})."
                )
        raise
    else:
        if connection is not None:
            try:
                await connection.close()
            except Exception as cleanup_error:
                raise DatabaseProvisionError(
                    "Failed to close the PostgreSQL connection."
                ) from cleanup_error
        return created


def _asyncpg_query_parameters(admin_url: URL) -> dict[str, object]:
    """Convert supported asyncpg options to connect keyword arguments.

    Supported options are asyncpg's timeout/cache settings, direct TLS,
    session targeting, authentication service options, and ssl/sslmode.
    """
    parameters: dict[str, object] = {}
    for key, raw_value in admin_url.query.items():
        if isinstance(raw_value, tuple):
            raise DatabaseProvisionError(
                f"Multiple values for asyncpg connection parameter '{key}' "
                "are not supported."
            )

        if key == "sslmode":
            if raw_value not in _SSL_MODES:
                raise DatabaseProvisionError(
                    "Unsupported sslmode value in database URL."
                )
            parameters["ssl"] = raw_value
            continue

        if key == "ssl":
            if raw_value.lower() in {"true", "false"}:
                parameters["ssl"] = raw_value.lower() == "true"
            elif raw_value in _SSL_MODES:
                parameters["ssl"] = raw_value
            else:
                raise DatabaseProvisionError("Unsupported ssl value in database URL.")
            continue

        if (
            key not in _ASYNCPG_INTEGER_PARAMETERS
            and key not in _ASYNCPG_FLOAT_PARAMETERS
            and key not in _ASYNCPG_BOOLEAN_PARAMETERS
            and key not in _ASYNCPG_STRING_PARAMETERS
        ):
            raise DatabaseProvisionError(
                f"Unsupported asyncpg connection parameter '{key}'."
            )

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
            raise DatabaseProvisionError(
                f"Invalid value for asyncpg connection parameter '{key}'."
            ) from None

    return parameters


def get_test_database_admin_url(database_url: str) -> URL:
    """Derive an admin URL from a test database URL.

    This function takes a TEST_DATABASE_URL and converts it to an admin URL
    that connects to the maintenance database (typically 'postgres') on the
    same server. This is used for provisioning the test database.

    The function preserves all original connection parameters including
    username, password, host, port, and query parameters by using the
    SQLAlchemy URL object's set() method rather than string conversion.

    Args:
        database_url: The TEST_DATABASE_URL from environment configuration.

    Returns:
        A SQLAlchemy URL object pointing to the maintenance database on the same server.

    Raises:
        DatabaseProvisionError: If the URL is invalid.
    """
    try:
        parsed = validate_test_database_url(database_url)
    except ValueError as e:
        raise DatabaseProvisionError(str(e)) from e

    # Use set() to change only the database name, preserving all other parameters
    # including username, password, host, port, and query parameters
    admin_url = parsed.set(database="postgres")

    return admin_url
