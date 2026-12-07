"""Tests for database provisioning functionality."""

import asyncio
from unittest.mock import AsyncMock, patch

import pytest
from sqlalchemy.engine import URL

from scripts import provision_database
from src.infrastructure.database.provision import (
    DatabaseProvisionError,
    get_test_database_admin_url,
    provision_test_database,
)


class TestProvisionDatabaseCli:
    """Safety checks for the test-database provisioning command."""

    @pytest.mark.parametrize(
        ("test_url", "application_url"),
        [
            (
                "postgresql://user@localhost/cubiland_test",
                "postgresql+asyncpg://user@localhost/cubiland",
            ),
            (
                "postgresql+asyncpg://user@localhost/another_database",
                "postgresql+asyncpg://user@localhost/cubiland",
            ),
            (
                "postgresql+asyncpg://user@db.example.com/cubiland_test",
                "postgresql+asyncpg://user@localhost/cubiland",
            ),
            (
                "postgresql+asyncpg://user@localhost/cubiland_test",
                "postgresql+asyncpg://user@localhost/cubiland_test",
            ),
        ],
    )
    def test_rejects_unsafe_urls_before_connecting(
        self,
        monkeypatch: pytest.MonkeyPatch,
        capsys: pytest.CaptureFixture[str],
        test_url: str,
        application_url: str,
    ) -> None:
        monkeypatch.setenv("TEST_DATABASE_URL", test_url)
        monkeypatch.setenv("DATABASE_URL", application_url)

        with patch("asyncpg.connect", new_callable=AsyncMock) as connect:
            with pytest.raises(SystemExit) as exc_info:
                asyncio.run(provision_database.main())

        assert exc_info.value.code == 1
        assert "ERROR:" in capsys.readouterr().err
        connect.assert_not_awaited()


class TestGetTestDatabaseAdminUrl:
    """Tests for get_test_database_admin_url."""

    def test_converts_test_url_to_admin_url(self) -> None:
        """Test that a test database URL is converted to an admin URL."""
        test_url = "postgresql+asyncpg://user:pass@localhost:5432/cubiland_test"
        admin_url = get_test_database_admin_url(test_url)

        # Function now returns a URL object directly
        assert isinstance(admin_url, URL)
        assert admin_url.drivername == "postgresql+asyncpg"
        assert admin_url.username == "user"
        # Password is preserved in the URL object (not masked like in string representation)
        assert admin_url.password == "pass"
        assert admin_url.host == "localhost"
        assert admin_url.port == 5432
        assert admin_url.database == "postgres"  # Maintenance database

    def test_preserves_connection_parameters(self) -> None:
        """Test that connection parameters are preserved in the admin URL."""
        test_url = "postgresql+asyncpg://cubiland:secret@db:5432/cubiland_test"
        admin_url = get_test_database_admin_url(test_url)

        assert isinstance(admin_url, URL)
        assert admin_url.username == "cubiland"
        # Password is preserved in the URL object
        assert admin_url.password == "secret"
        assert admin_url.host == "db"
        assert admin_url.port == 5432

    def test_handles_url_without_port(self) -> None:
        """Test that URLs without a port are handled correctly."""
        test_url = "postgresql+asyncpg://user@localhost/cubiland_test"
        admin_url = get_test_database_admin_url(test_url)

        assert isinstance(admin_url, URL)
        assert admin_url.database == "postgres"
        assert admin_url.host == "localhost"

    def test_rejects_invalid_url(self) -> None:
        """Test that invalid URLs raise DatabaseProvisionError."""
        with pytest.raises(DatabaseProvisionError, match="valid PostgreSQL async URL"):
            get_test_database_admin_url("not-a-url")

    def test_rejects_non_asyncpg_driver(self) -> None:
        """Test that non-asyncpg drivers are rejected."""
        with pytest.raises(DatabaseProvisionError):
            get_test_database_admin_url("postgresql://user@localhost/cubiland_test")

    def test_rejects_non_local_hostname(self) -> None:
        with pytest.raises(DatabaseProvisionError, match="allowed local hosts"):
            get_test_database_admin_url(
                "postgresql+asyncpg://user@remote.example/cubiland_test"
            )


class TestProvisionTestDatabase:
    """Tests for provision_test_database."""

    @pytest.mark.anyio
    async def test_creates_database_when_not_exists(self) -> None:
        """Test that the database is created when it doesn't exist."""
        admin_url = "postgresql+asyncpg://user:pass@localhost:5432/postgres"

        mock_conn = AsyncMock()
        mock_conn.fetchval.return_value = None  # Database doesn't exist
        mock_conn.execute = AsyncMock()
        mock_conn.close = AsyncMock()

        with patch("asyncpg.connect", return_value=mock_conn) as mock_connect:
            created = await provision_test_database(admin_url, "cubiland_test")

            assert created is True
            mock_connect.assert_called_once()
            mock_conn.fetchval.assert_called_once()
            mock_conn.execute.assert_called_once()
            # Verify CREATE DATABASE command
            create_call = mock_conn.execute.call_args[0][0]
            assert 'CREATE DATABASE "cubiland_test"' in create_call
            mock_conn.close.assert_called_once()

    @pytest.mark.anyio
    async def test_returns_false_when_database_exists(self) -> None:
        """Test that False is returned when the database already exists."""
        admin_url = "postgresql+asyncpg://user:pass@localhost:5432/postgres"

        mock_conn = AsyncMock()
        mock_conn.fetchval.return_value = 1  # Database exists
        mock_conn.close = AsyncMock()

        with patch("asyncpg.connect", return_value=mock_conn) as mock_connect:
            created = await provision_test_database(admin_url, "cubiland_test")

            assert created is False
            mock_connect.assert_called_once()
            mock_conn.fetchval.assert_called_once()
            # CREATE DATABASE should not be called
            mock_conn.execute.assert_not_called()
            mock_conn.close.assert_called_once()

    @pytest.mark.anyio
    async def test_rejects_invalid_admin_url(self) -> None:
        """Test that invalid admin URLs raise DatabaseProvisionError."""
        with pytest.raises(DatabaseProvisionError, match="valid PostgreSQL URL"):
            await provision_test_database("not-a-url", "cubiland_test")

    @pytest.mark.anyio
    async def test_rejects_non_asyncpg_driver(self) -> None:
        """Test that non-asyncpg drivers are rejected."""
        with pytest.raises(DatabaseProvisionError, match="Admin URL must use"):
            await provision_test_database(
                "postgresql://user@localhost/postgres", "cubiland_test"
            )

    @pytest.mark.anyio
    async def test_rejects_invalid_database_name(self) -> None:
        """Test that invalid database names are rejected."""
        admin_url = "postgresql+asyncpg://user@localhost/postgres"

        with pytest.raises(DatabaseProvisionError, match="Invalid test database name"):
            await provision_test_database(admin_url, "invalid-db-name!")

        with pytest.raises(DatabaseProvisionError, match="Invalid test database name"):
            await provision_test_database(admin_url, "")

        with pytest.raises(DatabaseProvisionError, match="Invalid test database name"):
            await provision_test_database(admin_url, "db with spaces")

    @pytest.mark.anyio
    async def test_handles_connection_error(self) -> None:
        """Test that connection errors are wrapped in DatabaseProvisionError."""
        admin_url = "postgresql+asyncpg://user:pass@localhost:5432/postgres"

        # Import asyncpg to use its exception classes
        import asyncpg  # type: ignore[import-untyped]

        with patch(
            "asyncpg.connect",
            side_effect=asyncpg.PostgresConnectionError("Connection failed"),
        ):
            with pytest.raises(DatabaseProvisionError, match="Failed to connect"):
                await provision_test_database(admin_url, "cubiland_test")

    @pytest.mark.anyio
    async def test_handles_os_error(self) -> None:
        """Test that OS errors (e.g., DNS resolution) are wrapped."""
        admin_url = "postgresql+asyncpg://user:pass@localhost:5432/postgres"

        with patch("asyncpg.connect", side_effect=OSError("Network unreachable")):
            with pytest.raises(DatabaseProvisionError, match="Failed to connect"):
                await provision_test_database(admin_url, "cubiland_test")

    @pytest.mark.anyio
    async def test_handles_postgres_error(self) -> None:
        """Test that PostgreSQL errors are wrapped in DatabaseProvisionError."""
        admin_url = "postgresql+asyncpg://user:pass@localhost:5432/postgres"

        import asyncpg  # type: ignore[import-untyped]

        operation_error = asyncpg.PostgresError("Query failed")
        mock_conn = AsyncMock()
        mock_conn.fetchval = AsyncMock(side_effect=operation_error)

        with patch("asyncpg.connect", return_value=mock_conn):
            with pytest.raises(DatabaseProvisionError, match="PostgreSQL error") as exc:
                await provision_test_database(admin_url, "cubiland_test")
            assert exc.value.__cause__ is operation_error
            mock_conn.close.assert_awaited_once()

    @pytest.mark.anyio
    async def test_database_creation_failure_closes_connection(self) -> None:
        import asyncpg  # type: ignore[import-untyped]

        operation_error = asyncpg.InsufficientPrivilegeError("Create failed")
        mock_conn = AsyncMock()
        mock_conn.fetchval.return_value = None
        mock_conn.execute.side_effect = operation_error

        with patch("asyncpg.connect", return_value=mock_conn):
            with pytest.raises(DatabaseProvisionError, match="PostgreSQL error") as exc:
                await provision_test_database(
                    "postgresql+asyncpg://user@localhost/postgres",
                    "cubiland_test",
                )

        assert exc.value.__cause__ is operation_error
        mock_conn.close.assert_awaited_once()

    @pytest.mark.anyio
    async def test_close_failure_without_operation_error_is_reported(self) -> None:
        mock_conn = AsyncMock()
        mock_conn.fetchval.return_value = None
        mock_conn.close.side_effect = RuntimeError("close failed")

        with patch("asyncpg.connect", return_value=mock_conn):
            with pytest.raises(
                DatabaseProvisionError, match="Failed to close the PostgreSQL"
            ) as exc:
                await provision_test_database(
                    "postgresql+asyncpg://user@localhost/postgres",
                    "cubiland_test",
                )

        assert isinstance(exc.value.__cause__, RuntimeError)
        mock_conn.close.assert_awaited_once()

    @pytest.mark.anyio
    async def test_close_failure_does_not_mask_query_failure(self) -> None:
        import asyncpg  # type: ignore[import-untyped]

        operation_error = asyncpg.PostgresError("Query failed")
        mock_conn = AsyncMock()
        mock_conn.fetchval.side_effect = operation_error
        mock_conn.close.side_effect = RuntimeError("close failed")

        with patch("asyncpg.connect", return_value=mock_conn):
            with pytest.raises(DatabaseProvisionError, match="PostgreSQL error") as exc:
                await provision_test_database(
                    "postgresql+asyncpg://user@localhost/postgres",
                    "cubiland_test",
                )

        assert exc.value.__cause__ is operation_error
        assert any("failed to close" in note for note in exc.value.__notes__)
        mock_conn.close.assert_awaited_once()

    @pytest.mark.anyio
    async def test_handles_duplicate_database_error(self) -> None:
        """Test that DuplicateDatabaseError is treated as already-provisioned."""
        admin_url = "postgresql+asyncpg://user:pass@localhost:5432/postgres"

        import asyncpg  # type: ignore[import-untyped]

        mock_conn = AsyncMock()
        mock_conn.fetchval.return_value = None  # Database doesn't exist initially
        mock_conn.execute = AsyncMock(
            side_effect=asyncpg.DuplicateDatabaseError("duplicate")
        )
        mock_conn.close = AsyncMock()

        with patch("asyncpg.connect", return_value=mock_conn):
            created = await provision_test_database(admin_url, "cubiland_test")

            # Should return False (already exists) instead of raising
            assert created is False
            # Connection should be closed
            mock_conn.close.assert_called_once()

    @pytest.mark.anyio
    async def test_connection_cleanup_on_success(self) -> None:
        """Test that connection is closed after successful database creation."""
        admin_url = "postgresql+asyncpg://user:pass@localhost:5432/postgres"

        mock_conn = AsyncMock()
        mock_conn.fetchval.return_value = None
        mock_conn.execute = AsyncMock()
        mock_conn.close = AsyncMock()

        with patch("asyncpg.connect", return_value=mock_conn):
            await provision_test_database(admin_url, "cubiland_test")

            mock_conn.close.assert_called_once()

    @pytest.mark.anyio
    async def test_connection_cleanup_when_exists(self) -> None:
        """Test that connection is closed when database already exists."""
        admin_url = "postgresql+asyncpg://user:pass@localhost:5432/postgres"

        mock_conn = AsyncMock()
        mock_conn.fetchval.return_value = 1
        mock_conn.close = AsyncMock()

        with patch("asyncpg.connect", return_value=mock_conn):
            await provision_test_database(admin_url, "cubiland_test")

            mock_conn.close.assert_called_once()

    @pytest.mark.anyio
    async def test_connection_cleanup_on_connection_error(self) -> None:
        """Test that cleanup is handled even when connection fails."""
        admin_url = "postgresql+asyncpg://user:pass@localhost:5432/postgres"

        import asyncpg  # type: ignore[import-untyped]

        with patch(
            "asyncpg.connect", side_effect=asyncpg.PostgresConnectionError("Failed")
        ):
            with pytest.raises(DatabaseProvisionError):
                await provision_test_database(admin_url, "cubiland_test")
            # No connection to close, but should not raise additional errors

    @pytest.mark.anyio
    async def test_preserves_url_encoded_password(self) -> None:
        """Test that URL-encoded special characters in passwords are preserved."""
        # Password with special characters that would be URL-encoded
        admin_url = "postgresql+asyncpg://user:p%40ss%2Fword@localhost:5432/postgres"

        mock_conn = AsyncMock()
        mock_conn.fetchval.return_value = None
        mock_conn.execute = AsyncMock()
        mock_conn.close = AsyncMock()

        with patch("asyncpg.connect", return_value=mock_conn) as mock_connect:
            await provision_test_database(admin_url, "cubiland_test")

            # The password should be passed as-is from the URL object
            call_kwargs = mock_connect.call_args[1]
            assert call_kwargs["password"] == "p@ss/word"  # SQLAlchemy decodes it

    @pytest.mark.anyio
    async def test_other_postgres_errors_not_suppressed(self) -> None:
        """Test that non-duplicate PostgreSQL errors are not suppressed."""
        admin_url = "postgresql+asyncpg://user:pass@localhost:5432/postgres"

        import asyncpg  # type: ignore[import-untyped]

        mock_conn = AsyncMock()
        mock_conn.fetchval.return_value = None
        mock_conn.execute = AsyncMock(
            side_effect=asyncpg.InsufficientPrivilegeError("Permission denied")
        )
        mock_conn.close = AsyncMock()

        with patch("asyncpg.connect", return_value=mock_conn):
            with pytest.raises(DatabaseProvisionError, match="PostgreSQL error"):
                await provision_test_database(admin_url, "cubiland_test")
            mock_conn.close.assert_called_once()

    @pytest.mark.anyio
    async def test_uses_correct_connection_parameters(self) -> None:
        """Test that connection parameters are extracted correctly from URL."""
        admin_url = "postgresql+asyncpg://testuser:testpass@dbhost:5433/postgres"

        mock_conn = AsyncMock()
        mock_conn.fetchval.return_value = None
        mock_conn.execute = AsyncMock()
        mock_conn.close = AsyncMock()

        with patch("asyncpg.connect", return_value=mock_conn) as mock_connect:
            await provision_test_database(admin_url, "test_db")

            mock_connect.assert_called_once_with(
                host="dbhost",
                port=5433,
                user="testuser",
                password="testpass",
                database="postgres",
            )

    @pytest.mark.anyio
    async def test_passes_supported_query_parameters_to_asyncpg(self) -> None:
        test_url = (
            "postgresql+asyncpg://user@localhost/cubiland_test"
            "?timeout=4.5&statement_cache_size=12&sslmode=require"
            "&direct_tls=true&target_session_attrs=primary"
        )
        admin_url = get_test_database_admin_url(test_url)
        mock_conn = AsyncMock()
        mock_conn.fetchval.return_value = None

        with patch("asyncpg.connect", return_value=mock_conn) as mock_connect:
            await provision_test_database(admin_url)

        kwargs = mock_connect.call_args.kwargs
        assert kwargs["timeout"] == 4.5
        assert kwargs["statement_cache_size"] == 12
        assert kwargs["ssl"] == "require"
        assert kwargs["direct_tls"] is True
        assert kwargs["target_session_attrs"] == "primary"

    @pytest.mark.anyio
    async def test_rejects_unsupported_query_parameters_before_connecting(self) -> None:
        admin_url = "postgresql+asyncpg://user@localhost/postgres?unknown_option=value"

        with patch("asyncpg.connect", new_callable=AsyncMock) as mock_connect:
            with pytest.raises(
                DatabaseProvisionError,
                match="Unsupported asyncpg connection parameter 'unknown_option'",
            ):
                await provision_test_database(admin_url)

        mock_connect.assert_not_awaited()

    @pytest.mark.anyio
    async def test_defaults_when_url_missing_optional_parts(self) -> None:
        """Test that defaults are applied for missing URL components."""
        admin_url = "postgresql+asyncpg://user@localhost/postgres"

        mock_conn = AsyncMock()
        mock_conn.fetchval.return_value = None
        mock_conn.execute = AsyncMock()
        mock_conn.close = AsyncMock()

        with patch("asyncpg.connect", return_value=mock_conn) as mock_connect:
            await provision_test_database(admin_url, "test_db")

            mock_connect.assert_called_once_with(
                host="localhost",
                port=5432,  # Default port
                user="user",
                password=None,  # No password
                database="postgres",
            )
