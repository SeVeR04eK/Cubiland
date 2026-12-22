import asyncio
import hashlib
import re
import sys
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from datetime import UTC, datetime, timedelta
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import AsyncMock, Mock
from uuid import UUID, uuid4

import pytest
from dotenv import load_dotenv
from fastapi import FastAPI
from fastapi.security import HTTPAuthorizationCredentials
from sqlalchemy import Integer, PrimaryKeyConstraint, select, text
from sqlalchemy.engine import URL
from sqlalchemy.ext.asyncio import (
    AsyncConnection,
    AsyncEngine,
    AsyncSession,
    async_sessionmaker,
    create_async_engine,
)
from sqlalchemy.orm import Mapped, mapped_column

from src.composition.identity import build_identity_unit_of_work
from src.core.config import PROJECT_ROOT, settings
from src.core.database_url import (
    normalize_asyncpg_connect_args,
    validate_test_database_url,
)
from src.infrastructure.database import session as session_module
from src.infrastructure.database.base import Base
from src.infrastructure.database.engine import SessionFactory, engine
from src.main import lifespan
from src.modules.identity.application.auth_service import (
    AuthenticationResult,
    IdentityAuthService,
)
from src.modules.identity.application.email_delivery import EmailOutboxDispatcher
from src.modules.identity.application.exceptions import EmailDeliveryError
from src.modules.identity.domain.exceptions import (
    AccountThrottleUnavailableError,
    InvalidCredentialsError,
    InvalidEmailVerificationTokenError,
    InvalidRefreshSessionError,
    UnverifiedUserError,
)
from src.modules.identity.domain.value_objects.password_hash import PasswordHash
from src.modules.identity.domain.value_objects.role import Role
from src.modules.identity.infrastructure.config import (
    IdentityRuntimeConfig,
    build_access_token_service,
)
from src.modules.identity.infrastructure.models import (
    RefreshSessionModel,
    RoleModel,
    UserModel,
    UserRoleModel,
)
from src.modules.identity.infrastructure.password_hasher import (
    Argon2IdPasswordHasher,
)
from src.modules.identity.infrastructure.refresh_token import SecureRefreshTokenService
from src.modules.identity.infrastructure.token_service import JwtAccessTokenService
from src.modules.identity.infrastructure.unit_of_work import (
    SqlAlchemyIdentityUnitOfWork,
)
from src.modules.user_profiles.application.account_profiles import (
    UserProfilesAccountProfiles,
)
from src.modules.user_profiles.application.profile_service import (
    ProfileChanges,
    UserProfileService,
)
from src.modules.user_profiles.domain import UsernameAlreadyExistsError, UserProfile
from src.modules.user_profiles.infrastructure.models import UserProfileModel
from src.modules.user_profiles.infrastructure.repositories import (
    SqlAlchemyUserProfileRepository,
)
from src.modules.user_profiles.infrastructure.unit_of_work import (
    SqlAlchemyUserProfilesUnitOfWork,
)


def _account_profiles(session: AsyncSession) -> UserProfilesAccountProfiles:
    return UserProfilesAccountProfiles(SqlAlchemyUserProfileRepository(session))


class DatabaseTestRecord(Base):
    __tablename__ = "database_test_records"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    value: Mapped[int] = mapped_column(Integer, nullable=False)


class CapturingEmailProvider:
    def __init__(self) -> None:
        self.emails: list[tuple[str, str, str]] = []

    async def send(self, recipient: str, subject: str, body: str) -> None:
        self.emails.append((recipient, subject, body))


class RecordingAsyncSession(AsyncSession):
    was_closed = False

    async def close(self) -> None:
        self.was_closed = True
        await super().close()


@asynccontextmanager
async def isolated_database() -> AsyncIterator[AsyncEngine]:
    """Create all tables in the test database, and drop them again at the end."""
    load_dotenv(PROJECT_ROOT / ".env")
    test_engine = _create_test_engine(
        settings.test_database_url.get_secret_value()
        if settings.test_database_url is not None
        else None,
        settings.database_url.get_secret_value(),
    )
    lock_connection: AsyncConnection | None = None
    lock_acquired = False
    try:
        lock_connection = await test_engine.connect()
        await lock_connection.execute(
            text("SELECT pg_advisory_lock(:lock_id)"),
            {"lock_id": 0x435542494C414E44},
        )
        await lock_connection.commit()
        lock_acquired = True
        async with test_engine.begin() as connection:
            await connection.run_sync(Base.metadata.drop_all)
            await connection.execute(text("DROP TABLE IF EXISTS alembic_version"))
            await connection.run_sync(Base.metadata.create_all)
        yield test_engine
    finally:
        try:
            if lock_acquired:
                try:
                    async with test_engine.begin() as connection:
                        await connection.run_sync(Base.metadata.drop_all)
                        await connection.execute(
                            text("DROP TABLE IF EXISTS alembic_version")
                        )
                finally:
                    if lock_connection is not None:
                        await lock_connection.execute(
                            text("SELECT pg_advisory_unlock(:lock_id)"),
                            {"lock_id": 0x435542494C414E44},
                        )
                        await lock_connection.commit()
        finally:
            try:
                if lock_connection is not None:
                    await lock_connection.close()
            finally:
                await test_engine.dispose()


@pytest.fixture
async def isolated_engine() -> AsyncIterator[AsyncEngine]:
    async with isolated_database() as engine:
        yield engine


def _test_database_url(value: str | None, application_database_url: str) -> URL:
    if not value:
        raise RuntimeError(
            "TEST_DATABASE_URL must point to a dedicated local test database."
        )

    try:
        return validate_test_database_url(value, application_database_url)
    except ValueError as e:
        raise RuntimeError(str(e)) from e


def _create_test_engine(
    value: str | None,
    application_database_url: str,
) -> AsyncEngine:
    test_url = _test_database_url(value, application_database_url)
    connect_args = normalize_asyncpg_connect_args(test_url)
    return create_async_engine(test_url.set(query={}), connect_args=connect_args)


def test_database_url_guard_requires_explicit_test_database() -> None:
    """Test that missing TEST_DATABASE_URL is rejected."""
    with pytest.raises(RuntimeError, match="dedicated local test database"):
        _test_database_url(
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
        _test_database_url(
            test_url,
            "postgresql+asyncpg://user@localhost/cubiland",
        )


def test_database_url_guard_rejects_application_database() -> None:
    """Test that using the application database for tests is rejected."""
    test_url = "postgresql+asyncpg://localhost/cubiland_test"

    with pytest.raises(RuntimeError, match="must not target the application database"):
        _test_database_url(test_url, test_url)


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
            _test_database_url(
                test_url,
                "postgresql+asyncpg://user@localhost/cubiland",
            )


def test_database_url_guard_rejects_unsupported_query_parameters() -> None:
    test_url = "postgresql+asyncpg://localhost/cubiland_test?unknown_option=value"
    with pytest.raises(RuntimeError, match="Unsupported asyncpg connection parameter"):
        _test_database_url(
            test_url,
            "postgresql+asyncpg://user@localhost/cubiland",
        )


def test_database_url_guard_accepts_supported_connection_options() -> None:
    test_url = (
        "postgresql+asyncpg://localhost/cubiland_test"
        "?sslmode=require&timeout=4.5&statement_cache_size=12&direct_tls=true"
    )

    validated_url = _test_database_url(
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
    monkeypatch.setattr(sys.modules[__name__], "create_async_engine", create_engine)
    test_url = (
        "postgresql+asyncpg://localhost/cubiland_test"
        "?sslmode=require&statement_cache_size=12"
    )

    _create_test_engine(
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
    monkeypatch.setattr(sys.modules[__name__], "create_async_engine", create_engine)
    test_url = "postgresql+asyncpg://localhost/cubiland_test?database=other"

    with pytest.raises(RuntimeError, match="connection-target overriding"):
        _create_test_engine(
            test_url,
            "postgresql+asyncpg://user@localhost/cubiland",
        )

    create_engine.assert_not_called()


@pytest.fixture
def isolated_session_factory(
    isolated_engine: AsyncEngine,
) -> async_sessionmaker[AsyncSession]:
    return async_sessionmaker(
        isolated_engine,
        class_=AsyncSession,
        expire_on_commit=False,
    )


def test_application_engine_is_initialized_once_with_configured_pool() -> None:
    assert engine is SessionFactory.kw.get("bind")
    assert engine.dialect.name == "postgresql"
    assert engine.dialect.driver == "asyncpg"
    assert engine.pool.size() == settings.database_pool_size


@pytest.mark.anyio
async def test_application_lifespan_disposes_database_engine(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    dispose = AsyncMock()
    monkeypatch.setattr("src.main.engine", SimpleNamespace(dispose=dispose))
    # Disable Redis initialization for this test
    monkeypatch.setattr("src.core.config.settings.redis_url", None)

    async with lifespan(FastAPI()):
        pass

    dispose.assert_awaited_once_with()


@pytest.mark.anyio
async def test_database_connection_and_session_creation(
    isolated_session_factory: async_sessionmaker[AsyncSession],
) -> None:
    async with isolated_session_factory() as session:
        result = await session.execute(text("SELECT 1"))
        scalar: int = result.scalar_one()

    assert scalar == 1


@pytest.mark.anyio
async def test_login_rehashes_outdated_argon2_hash_in_database(
    isolated_session_factory: async_sessionmaker[AsyncSession],
) -> None:
    from argon2 import PasswordHasher as Argon2PasswordHasher
    from argon2.low_level import Type

    password = "a sufficiently long passphrase"
    outdated = Argon2PasswordHasher(
        time_cost=1,
        memory_cost=1024,
        parallelism=1,
        hash_len=32,
        salt_len=16,
        type=Type.ID,
    )
    old_hash = outdated.hash(password)
    now = datetime.now(UTC)
    user_id = uuid4()

    async with isolated_session_factory() as session:
        async with session.begin():
            role = RoleModel(name=Role.USER.value)
            session.add(
                UserModel(
                    id=user_id,
                    email="rehash-success@example.test",
                    password_hash=old_hash,
                    is_active=True,
                    is_verified=True,
                    created_at=now,
                    updated_at=now,
                )
            )
            session.add(role)
            await session.flush()
            session.add(UserRoleModel(user_id=user_id, role_id=role.id))

    async with isolated_session_factory() as session:
        current_hasher = Argon2IdPasswordHasher()
        service = IdentityAuthService(
            build_identity_unit_of_work(session),
            current_hasher,
            JwtAccessTokenService(
                secret="test-secret-that-is-not-used-outside-this-test",
                issuer="cubiland-test",
                audience="cubiland-test",
                lifetime=timedelta(minutes=15),
            ),
            SecureRefreshTokenService(),
            IdentityRuntimeConfig(
                access_token_lifetime=timedelta(minutes=15),
                refresh_token_lifetime=timedelta(days=30),
            ),
            SimpleNamespace(now=lambda: datetime.now(UTC)),
        )

        result = await service.login(
            "rehash-success@example.test", password, client_ip="127.0.0.1"
        )
        await session.commit()

    async with isolated_session_factory() as independent_session:
        stored = await independent_session.get(UserModel, user_id)
        assert stored is not None
        assert stored.password_hash != old_hash
        assert current_hasher.verify(password, PasswordHash(stored.password_hash))
        assert current_hasher.needs_rehash(PasswordHash(stored.password_hash)) is False
        assert result.access_token
        assert result.refresh_token

        sessions = (
            await independent_session.scalars(
                select(RefreshSessionModel).where(
                    RefreshSessionModel.user_id == user_id
                )
            )
        ).all()
        assert len(sessions) == 1


@pytest.mark.anyio
async def test_username_login_rehash_cannot_overwrite_concurrent_password_reset(
    isolated_session_factory: async_sessionmaker[AsyncSession],
) -> None:
    import hashlib

    from src.modules.identity.domain import PasswordResetToken
    from src.modules.identity.infrastructure.models import PasswordResetTokenModel
    from src.modules.identity.infrastructure.repositories import (
        SqlAlchemyPasswordResetTokenRepository,
        SqlAlchemyUserRepository,
    )
    from src.shared.domain import UserId

    now = datetime.now(UTC)
    user_id = uuid4()
    raw_reset_token = "username-login-race-reset-token"
    login_password = "old password phrase"
    password_hash = "legacy-hash"

    login_lock_acquired = asyncio.Event()
    release_login_lock = asyncio.Event()

    class GatedUserRepository(SqlAlchemyUserRepository):
        # Login by username resolves the account id through the profiles port
        # and then takes the account row lock with this method.
        async def get_by_id_for_update(self, user_id):
            user = await super().get_by_id_for_update(user_id)
            if user is not None:
                login_lock_acquired.set()
                await release_login_lock.wait()
            return user

    class GatedUnitOfWork(SqlAlchemyIdentityUnitOfWork):
        def __init__(self, session: AsyncSession) -> None:
            super().__init__(session, _account_profiles(session))
            self.users = GatedUserRepository(session)

    class TestPasswordHasher:
        def verify(self, password: str, stored_hash: PasswordHash) -> bool:
            return password == login_password and stored_hash.value == password_hash

        def needs_rehash(self, stored_hash: PasswordHash) -> bool:
            return stored_hash.value == password_hash

        def hash(self, password: str) -> PasswordHash:
            return PasswordHash(f"rehash:{password}")

    hasher = TestPasswordHasher()
    async with isolated_session_factory() as session:
        async with session.begin():
            role = RoleModel(name=Role.USER.value)
            session.add(
                UserModel(
                    id=user_id,
                    email="username-rehash-race@example.test",
                    password_hash=password_hash,
                    is_active=True,
                    is_verified=True,
                    created_at=now,
                    updated_at=now,
                )
            )
            session.add(
                UserProfileModel(
                    id=uuid4(),
                    user_id=user_id,
                    username="username_rehash_race",
                    display_name="Username Rehash Race",
                    created_at=now,
                    updated_at=now,
                )
            )
            session.add(role)
            await session.flush()
            session.add(UserRoleModel(user_id=user_id, role_id=role.id))
            await SqlAlchemyPasswordResetTokenRepository(session).add(
                PasswordResetToken.create(
                    hashlib.sha256(raw_reset_token.encode("utf-8")).hexdigest(),
                    UserId(user_id),
                    now + timedelta(minutes=15),
                    created_at=now,
                )
            )

    identity_config = IdentityRuntimeConfig(
        access_token_lifetime=timedelta(minutes=15),
        refresh_token_lifetime=timedelta(days=30),
        password_reset_token_lifetime=timedelta(minutes=15),
    )
    access_tokens = JwtAccessTokenService(
        secret="test-secret-that-is-not-used-outside-this-test",
        issuer="cubiland-test",
        audience="cubiland-test",
        lifetime=timedelta(minutes=15),
    )
    refresh_tokens = SecureRefreshTokenService()

    def create_service(session: AsyncSession, *, gated: bool) -> IdentityAuthService:
        return IdentityAuthService(
            GatedUnitOfWork(session) if gated else build_identity_unit_of_work(session),
            hasher,
            access_tokens,
            refresh_tokens,
            identity_config,
            SimpleNamespace(now=lambda: datetime.now(UTC)),
        )

    async def login() -> AuthenticationResult:
        async with isolated_session_factory() as session:
            return await create_service(session, gated=True).login(
                "username_rehash_race",
                login_password,
                client_ip="127.0.0.1",
            )

    async def reset() -> bool:
        async with isolated_session_factory() as session:
            return await create_service(session, gated=False).reset_password(
                raw_reset_token,
                "new reset password phrase",
            )

    async def wait_for_user_lock_waiter(task: asyncio.Task[bool]) -> None:
        deadline = asyncio.get_running_loop().time() + 10
        last_waiting_requests = 0
        while asyncio.get_running_loop().time() < deadline:
            if task.done():
                task.result()
                raise AssertionError(
                    "Password reset completed before waiting for the login's user lock."
                )
            async with isolated_session_factory() as monitor:
                waiting_requests = await monitor.scalar(
                    text(
                        """
                        SELECT count(*)
                        FROM pg_stat_activity AS activity
                        WHERE activity.datname = current_database()
                          AND activity.wait_event_type = 'Lock'
                          AND cardinality(pg_blocking_pids(activity.pid)) > 0
                          AND activity.query ILIKE '%identity_users%'
                        """
                    )
                )
            last_waiting_requests = waiting_requests or 0
            if last_waiting_requests:
                return
            await asyncio.sleep(0.01)
        raise AssertionError(
            "Password reset did not wait for the user row lock; "
            f"observed {last_waiting_requests} waiters."
        )

    login_task = asyncio.create_task(login())
    reset_task: asyncio.Task[bool] | None = None
    login_result: AuthenticationResult | None = None
    reset_result: bool | None = None
    try:
        await asyncio.wait_for(login_lock_acquired.wait(), timeout=10)
        reset_task = asyncio.create_task(reset())
        await wait_for_user_lock_waiter(reset_task)
        release_login_lock.set()
        login_result = await asyncio.wait_for(login_task, timeout=10)
        reset_result = await asyncio.wait_for(reset_task, timeout=10)
    finally:
        release_login_lock.set()
        pending = [task for task in (login_task, reset_task) if task is not None]
        for task in pending:
            if not task.done():
                task.cancel()
        await asyncio.gather(*pending, return_exceptions=True)

    assert login_result is not None and login_result.access_token
    assert reset_result is True
    async with isolated_session_factory() as session:
        stored_user = await session.get(UserModel, user_id)
        stored_reset_token = await session.get(
            PasswordResetTokenModel,
            hashlib.sha256(raw_reset_token.encode("utf-8")).hexdigest(),
        )
    assert stored_user is not None
    assert stored_user.password_hash == "rehash:new reset password phrase"
    assert stored_reset_token is not None
    assert stored_reset_token.consumed_at is not None


@pytest.mark.anyio
async def test_failed_login_with_outdated_hash_does_not_rehash_or_create_session(
    isolated_session_factory: async_sessionmaker[AsyncSession],
) -> None:
    from argon2 import PasswordHasher as Argon2PasswordHasher
    from argon2.low_level import Type

    password = "a sufficiently long passphrase"
    outdated = Argon2PasswordHasher(
        time_cost=1,
        memory_cost=1024,
        parallelism=1,
        hash_len=32,
        salt_len=16,
        type=Type.ID,
    )
    old_hash = outdated.hash(password)
    now = datetime.now(UTC)
    user_id = uuid4()

    async with isolated_session_factory() as session:
        async with session.begin():
            role = RoleModel(name=Role.USER.value)
            session.add(
                UserModel(
                    id=user_id,
                    email="rehash-failure@example.test",
                    password_hash=old_hash,
                    is_active=True,
                    is_verified=True,
                    created_at=now,
                    updated_at=now,
                )
            )
            session.add(role)
            await session.flush()
            session.add(UserRoleModel(user_id=user_id, role_id=role.id))

    async with isolated_session_factory() as session:
        hasher = Argon2IdPasswordHasher()
        service = IdentityAuthService(
            build_identity_unit_of_work(session),
            hasher,
            JwtAccessTokenService(
                secret="test-secret-that-is-not-used-outside-this-test",
                issuer="cubiland-test",
                audience="cubiland-test",
                lifetime=timedelta(minutes=15),
            ),
            SecureRefreshTokenService(),
            IdentityRuntimeConfig(
                access_token_lifetime=timedelta(minutes=15),
                refresh_token_lifetime=timedelta(days=30),
            ),
            SimpleNamespace(now=lambda: datetime.now(UTC)),
        )

        with pytest.raises(InvalidCredentialsError):
            await service.login(
                "rehash-failure@example.test", "wrong password", client_ip="127.0.0.1"
            )

    async with isolated_session_factory() as independent_session:
        stored = await independent_session.get(UserModel, user_id)
        assert stored is not None
        assert stored.password_hash == old_hash

        sessions = (
            await independent_session.scalars(
                select(RefreshSessionModel).where(
                    RefreshSessionModel.user_id == user_id
                )
            )
        ).all()
        assert sessions == []


@pytest.mark.anyio
async def test_concurrent_refresh_requests_serialize_and_revoke_token_family(
    isolated_session_factory: async_sessionmaker[AsyncSession],
) -> None:
    now = datetime.now(UTC)
    user_id = uuid4()
    session_id = uuid4()
    token_family_id = uuid4()
    refresh_tokens = SecureRefreshTokenService()
    original_refresh_token = refresh_tokens.generate()

    async with isolated_session_factory() as session:
        async with session.begin():
            role = RoleModel(name=Role.USER.value)
            session.add(
                UserModel(
                    id=user_id,
                    email="refresh-concurrency@example.test",
                    password_hash="not-used-by-refresh",
                    is_active=True,
                    is_verified=True,
                    created_at=now,
                    updated_at=now,
                )
            )
            session.add(role)
            await session.flush()
            session.add(
                UserRoleModel(
                    user_id=user_id,
                    role_id=role.id,
                )
            )
            session.add(
                RefreshSessionModel(
                    id=session_id,
                    user_id=user_id,
                    token_hash=refresh_tokens.hash(original_refresh_token),
                    token_family_id=token_family_id,
                    created_at=now,
                    expires_at=now + timedelta(days=1),
                )
            )

    access_tokens = JwtAccessTokenService(
        secret="test-secret-that-is-not-used-outside-this-test",
        issuer="cubiland-test",
        audience="cubiland-test",
        lifetime=timedelta(minutes=15),
    )
    identity_config = IdentityRuntimeConfig(
        access_token_lifetime=timedelta(minutes=15),
        refresh_token_lifetime=timedelta(days=1),
    )

    async def refresh() -> AuthenticationResult:
        async with isolated_session_factory() as session:
            service = IdentityAuthService(
                build_identity_unit_of_work(session),
                Mock(),
                access_tokens,
                refresh_tokens,
                identity_config,
                SimpleNamespace(now=lambda: datetime.now(UTC)),
            )
            return await service.refresh(original_refresh_token)

    lock_acquired = asyncio.Event()
    release_lock = asyncio.Event()

    async def hold_user_row_lock() -> None:
        async with isolated_session_factory() as session:
            async with session.begin():
                await session.execute(
                    select(UserModel.id)
                    .where(UserModel.id == user_id)
                    .with_for_update()
                )
                lock_acquired.set()
                await release_lock.wait()

    async def wait_for_refresh_lock_waiters() -> None:
        deadline = asyncio.get_running_loop().time() + 10
        last_waiting_requests = 0
        while asyncio.get_running_loop().time() < deadline:
            async with isolated_session_factory() as monitor:
                waiting_requests = await monitor.scalar(
                    text(
                        """
                        SELECT count(*)
                        FROM pg_stat_activity AS activity
                        WHERE activity.datname = current_database()
                          AND activity.wait_event_type = 'Lock'
                          AND cardinality(pg_blocking_pids(activity.pid)) > 0
                          AND activity.query ILIKE '%identity_users%'
                        """
                    )
                )
            last_waiting_requests = waiting_requests or 0
            if waiting_requests == 2:
                return
            await asyncio.sleep(0.01)
        raise AssertionError(
            "Expected two refresh requests to block on the user row lock; "
            f"observed {last_waiting_requests}."
        )

    lock_holder = asyncio.create_task(hold_user_row_lock())
    readiness = asyncio.create_task(lock_acquired.wait())
    refresh_requests: list[asyncio.Task[AuthenticationResult]] = []
    try:
        done, _ = await asyncio.wait(
            {readiness, lock_holder},
            timeout=10,
            return_when=asyncio.FIRST_COMPLETED,
        )
        if readiness not in done:
            if lock_holder in done:
                await lock_holder
            raise TimeoutError("The refresh lock holder did not signal readiness.")
        refresh_requests = [
            asyncio.create_task(refresh()),
            asyncio.create_task(refresh()),
        ]
        await wait_for_refresh_lock_waiters()
    except BaseException:
        for request in refresh_requests:
            request.cancel()
        if refresh_requests:
            await asyncio.gather(*refresh_requests, return_exceptions=True)
        raise
    finally:
        readiness.cancel()
        await asyncio.gather(readiness, return_exceptions=True)
        release_lock.set()
        await lock_holder

    results = await asyncio.gather(*refresh_requests, return_exceptions=True)
    assert sum(not isinstance(result, BaseException) for result in results) == 1
    assert (
        sum(isinstance(result, InvalidRefreshSessionError) for result in results) == 1
    )

    async with isolated_session_factory() as session:
        family_sessions = (
            await session.scalars(
                select(RefreshSessionModel).where(
                    RefreshSessionModel.token_family_id == token_family_id
                )
            )
        ).all()

    assert len(family_sessions) == 2
    assert all(record.revoked_at is not None for record in family_sessions)
    original_session = next(
        record for record in family_sessions if record.id == session_id
    )
    replacement_session = next(
        record for record in family_sessions if record.id != session_id
    )
    assert original_session.replaced_by_session_id == replacement_session.id


@pytest.mark.anyio
async def test_refresh_and_password_reset_follow_user_then_session_lock_order(
    isolated_session_factory: async_sessionmaker[AsyncSession],
) -> None:
    import hashlib

    from src.modules.identity.application.auth_service import IdentityAuthService
    from src.modules.identity.domain import PasswordResetToken
    from src.modules.identity.infrastructure.models import PasswordResetTokenModel
    from src.modules.identity.infrastructure.repositories import (
        SqlAlchemyPasswordResetTokenRepository,
        SqlAlchemyRefreshSessionRepository,
    )
    from src.shared.domain import UserId

    now = datetime.now(UTC)
    user_id = uuid4()
    session_id = uuid4()
    token_family_id = uuid4()
    refresh_tokens = SecureRefreshTokenService()
    raw_refresh_token = refresh_tokens.generate()
    raw_reset_token = "refresh-reset-lock-order-token"
    reset_hash = hashlib.sha256(raw_reset_token.encode("utf-8")).hexdigest()

    async with isolated_session_factory() as session:
        async with session.begin():
            role = RoleModel(name=Role.USER.value)
            session.add(
                UserModel(
                    id=user_id,
                    email="refresh-reset-lock-order@example.test",
                    password_hash="not-used",
                    is_active=True,
                    is_verified=True,
                    created_at=now,
                    updated_at=now,
                )
            )
            session.add(role)
            await session.flush()
            session.add(UserRoleModel(user_id=user_id, role_id=role.id))
            session.add(
                RefreshSessionModel(
                    id=session_id,
                    user_id=user_id,
                    token_hash=refresh_tokens.hash(raw_refresh_token),
                    token_family_id=token_family_id,
                    created_at=now,
                    expires_at=now + timedelta(days=1),
                )
            )
            await SqlAlchemyPasswordResetTokenRepository(session).add(
                PasswordResetToken.create(
                    reset_hash,
                    UserId(user_id),
                    now + timedelta(minutes=15),
                    created_at=now,
                )
            )

    reset_revoke_started = asyncio.Event()
    release_reset_revoke = asyncio.Event()

    class GatedRefreshSessionRepository(SqlAlchemyRefreshSessionRepository):
        async def revoke_user_sessions(self, locked_user_id: UserId) -> int:
            reset_revoke_started.set()
            await release_reset_revoke.wait()
            return await super().revoke_user_sessions(locked_user_id)

    class GatedUnitOfWork(SqlAlchemyIdentityUnitOfWork):
        def __init__(self, session: AsyncSession, *, reset_flow: bool) -> None:
            super().__init__(session, _account_profiles(session))
            self.sessions = (
                GatedRefreshSessionRepository(session)
                if reset_flow
                else SqlAlchemyRefreshSessionRepository(session)
            )

    class TestPasswordHasher:
        def hash(self, password: str) -> PasswordHash:
            return PasswordHash(f"reset:{password}")

        def verify(self, _password: str, _password_hash: PasswordHash) -> bool:
            return False

        def needs_rehash(self, _password_hash: PasswordHash) -> bool:
            return False

    def create_service(
        session: AsyncSession, *, reset_flow: bool
    ) -> IdentityAuthService:
        return IdentityAuthService(
            GatedUnitOfWork(session, reset_flow=reset_flow),
            TestPasswordHasher(),
            JwtAccessTokenService(
                secret="test-secret-that-is-not-used-outside-this-test",
                issuer="cubiland-test",
                audience="cubiland-test",
                lifetime=timedelta(minutes=15),
            ),
            refresh_tokens,
            SimpleNamespace(
                access_token_lifetime=timedelta(minutes=15),
                refresh_token_lifetime=timedelta(days=30),
                password_reset_token_lifetime=timedelta(minutes=15),
            ),
            SimpleNamespace(now=lambda: datetime.now(UTC)),
        )

    async def reset_password() -> bool:
        async with isolated_session_factory() as session:
            return await create_service(session, reset_flow=True).reset_password(
                raw_reset_token,
                "new reset password phrase",
            )

    async def refresh_session():
        async with isolated_session_factory() as session:
            return await create_service(session, reset_flow=False).refresh(
                raw_refresh_token
            )

    async def wait_for_user_lock_waiter(task: asyncio.Task) -> None:
        deadline = asyncio.get_running_loop().time() + 10
        last_waiting_requests = 0
        while asyncio.get_running_loop().time() < deadline:
            if task.done():
                task.result()
                raise AssertionError(
                    "Refresh completed before contending on the password-reset user lock."
                )
            async with isolated_session_factory() as monitor:
                waiting_requests = await monitor.scalar(
                    text(
                        """
                        SELECT count(*)
                        FROM pg_stat_activity AS activity
                        WHERE activity.datname = current_database()
                          AND activity.wait_event_type = 'Lock'
                          AND cardinality(pg_blocking_pids(activity.pid)) > 0
                          AND activity.query ILIKE '%identity_users%'
                        """
                    )
                )
            last_waiting_requests = waiting_requests or 0
            if last_waiting_requests:
                return
            await asyncio.sleep(0.01)
        raise AssertionError(
            "Refresh did not wait for the user lock held by password reset; "
            f"observed {last_waiting_requests} waiters."
        )

    reset_task = asyncio.create_task(reset_password())
    refresh_task: asyncio.Task | None = None
    try:
        await asyncio.wait_for(reset_revoke_started.wait(), timeout=10)
        refresh_task = asyncio.create_task(refresh_session())
        await wait_for_user_lock_waiter(refresh_task)
        release_reset_revoke.set()
        assert await asyncio.wait_for(reset_task, timeout=10) is True
        with pytest.raises(InvalidRefreshSessionError):
            await asyncio.wait_for(refresh_task, timeout=10)
    finally:
        release_reset_revoke.set()
        tasks = [reset_task]
        if refresh_task is not None:
            tasks.append(refresh_task)
        for task in tasks:
            if not task.done():
                task.cancel()
        await asyncio.gather(*tasks, return_exceptions=True)

    async with isolated_session_factory() as session:
        records = (
            await session.scalars(
                select(RefreshSessionModel).where(
                    RefreshSessionModel.user_id == user_id
                )
            )
        ).all()
        reset_record = await session.get(PasswordResetTokenModel, reset_hash)
    assert records
    assert all(record.revoked_at is not None for record in records)
    assert reset_record is not None and reset_record.consumed_at is not None


@pytest.mark.anyio
async def test_rotation_records_last_used_at_but_logout_does_not(
    isolated_session_factory: async_sessionmaker[AsyncSession],
) -> None:
    now = datetime.now(UTC)
    user_id = uuid4()
    rotated_id = uuid4()
    successor_id = uuid4()
    logged_out_id = uuid4()
    token_family_id = uuid4()
    async with isolated_session_factory() as session:
        async with session.begin():
            session.add(
                UserModel(
                    id=user_id,
                    email="last-used@example.test",
                    password_hash="not-used",
                    is_active=True,
                    is_verified=True,
                    created_at=now,
                    updated_at=now,
                )
            )
            await session.flush()
            for record_id, token_hash in (
                (rotated_id, "rotated-session-hash"),
                (successor_id, "successor-session-hash"),
                (logged_out_id, "logged-out-session-hash"),
            ):
                session.add(
                    RefreshSessionModel(
                        id=record_id,
                        user_id=user_id,
                        token_hash=token_hash,
                        token_family_id=token_family_id,
                        created_at=now,
                        expires_at=now + timedelta(days=1),
                    )
                )

    async with isolated_session_factory() as session:
        async with session.begin():
            work = build_identity_unit_of_work(session)
            assert await work.sessions.revoke(
                rotated_id,
                replaced_by_session_id=successor_id,
            )
            assert await work.sessions.revoke(logged_out_id)

    async with isolated_session_factory() as session:
        rotated = await session.get(RefreshSessionModel, rotated_id)
        logged_out = await session.get(RefreshSessionModel, logged_out_id)

    assert rotated is not None and logged_out is not None
    assert rotated.revoked_at is not None
    assert rotated.last_used_at == rotated.revoked_at
    assert logged_out.revoked_at is not None
    assert logged_out.last_used_at is None


@pytest.mark.anyio
async def test_family_sweep_racing_rotation_revokes_the_successor(
    isolated_session_factory: async_sessionmaker[AsyncSession],
) -> None:
    now = datetime.now(UTC)
    user_id = uuid4()
    session_id = uuid4()
    successor_id = uuid4()
    token_family_id = uuid4()
    async with isolated_session_factory() as session:
        async with session.begin():
            session.add(
                UserModel(
                    id=user_id,
                    email="family-sweep-race@example.test",
                    password_hash="not-used",
                    is_active=True,
                    is_verified=True,
                    created_at=now,
                    updated_at=now,
                )
            )
            await session.flush()
            session.add(
                RefreshSessionModel(
                    id=session_id,
                    user_id=user_id,
                    token_hash="original-session-hash",
                    token_family_id=token_family_id,
                    created_at=now,
                    expires_at=now + timedelta(days=1),
                )
            )

    rotation_locked = asyncio.Event()
    release_rotation = asyncio.Event()
    sweep_task: asyncio.Task[None] | None = None

    async def rotate() -> None:
        async with isolated_session_factory() as session:
            async with session.begin():
                work = build_identity_unit_of_work(session)
                presented = await work.sessions.get_by_token_hash_for_update(
                    "original-session-hash"
                )
                assert presented is not None
                session.add(
                    RefreshSessionModel(
                        id=successor_id,
                        user_id=user_id,
                        token_hash="successor-session-hash",
                        token_family_id=token_family_id,
                        created_at=now,
                        expires_at=now + timedelta(days=1),
                    )
                )
                await session.flush()
                assert await work.sessions.revoke(
                    session_id,
                    replaced_by_session_id=successor_id,
                )
                rotation_locked.set()
                await release_rotation.wait()

    async def sweep() -> None:
        async with isolated_session_factory() as session:
            async with session.begin():
                work = build_identity_unit_of_work(session)
                await work.sessions.revoke_family(token_family_id)

    async def wait_for_sweep_lock_waiter() -> None:
        deadline = asyncio.get_running_loop().time() + 10
        while asyncio.get_running_loop().time() < deadline:
            async with isolated_session_factory() as monitor:
                waiting = await monitor.scalar(
                    text(
                        """
                        SELECT count(*)
                        FROM pg_stat_activity AS activity
                        WHERE activity.datname = current_database()
                          AND activity.wait_event_type = 'Lock'
                          AND cardinality(pg_blocking_pids(activity.pid)) > 0
                          AND activity.query ILIKE '%identity_refresh_sessions%'
                        """
                    )
                )
            if waiting:
                return
            await asyncio.sleep(0.01)
        raise AssertionError(
            "The family sweep did not wait for the in-flight rotation."
        )

    rotation_task = asyncio.create_task(rotate())
    try:
        await asyncio.wait_for(rotation_locked.wait(), timeout=10)
        sweep_task = asyncio.create_task(sweep())
        await wait_for_sweep_lock_waiter()
    finally:
        release_rotation.set()
        await rotation_task
        if sweep_task is not None:
            await sweep_task

    async with isolated_session_factory() as session:
        family_sessions = (
            await session.scalars(
                select(RefreshSessionModel).where(
                    RefreshSessionModel.token_family_id == token_family_id
                )
            )
        ).all()
    assert len(family_sessions) == 2
    assert all(record.revoked_at is not None for record in family_sessions)


@pytest.mark.anyio
async def test_session_dependency_closes_and_rolls_back_without_committing(
    isolated_engine: AsyncEngine,
    isolated_session_factory: async_sessionmaker[AsyncSession],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    recording_factory: async_sessionmaker[RecordingAsyncSession] = async_sessionmaker(
        isolated_engine,
        class_=RecordingAsyncSession,
        expire_on_commit=False,
    )
    monkeypatch.setattr(session_module, "SessionFactory", recording_factory)

    dependency = session_module.get_session()
    session = await anext(dependency)
    session.add(DatabaseTestRecord(value=7))
    await session.flush()
    await dependency.aclose()

    assert isinstance(session, RecordingAsyncSession)
    assert session.was_closed
    async with isolated_session_factory() as verification_session:
        count = await verification_session.scalar(
            select(DatabaseTestRecord.id).limit(1)
        )
    assert count is None


@pytest.mark.anyio
async def test_successful_transaction_persists_changes(
    isolated_session_factory: async_sessionmaker[AsyncSession],
) -> None:
    async with isolated_session_factory() as session:
        async with session.begin():
            session.add(DatabaseTestRecord(value=11))

    async with isolated_session_factory() as verification_session:
        value = await verification_session.scalar(select(DatabaseTestRecord.value))
    assert value == 11


@pytest.mark.anyio
async def test_failed_transaction_rolls_back_changes(
    isolated_session_factory: async_sessionmaker[AsyncSession],
) -> None:
    async with isolated_session_factory() as session:
        with pytest.raises(RuntimeError, match="rollback test"):
            async with session.begin():
                session.add(DatabaseTestRecord(value=13))
                raise RuntimeError("rollback test")

    async with isolated_session_factory() as verification_session:
        count = await verification_session.scalar(
            select(DatabaseTestRecord.id).limit(1)
        )
    assert count is None


@pytest.mark.anyio
async def test_uncommitted_changes_are_isolated_between_sessions(
    isolated_session_factory: async_sessionmaker[AsyncSession],
) -> None:
    async with isolated_session_factory() as writer:
        writer.add(DatabaseTestRecord(value=17))
        await writer.flush()
        async with isolated_session_factory() as reader:
            count = await reader.scalar(select(DatabaseTestRecord.id).limit(1))

    assert count is None


def test_base_metadata_uses_stable_constraint_names() -> None:
    assert Base.metadata.naming_convention["pk"] == "pk_%(table_name)s"
    table = Base.metadata.tables["database_test_records"]
    primary_key = next(
        constraint
        for constraint in table.constraints
        if isinstance(constraint, PrimaryKeyConstraint)
    )
    assert primary_key.name == "pk_database_test_records"


def test_alembic_configuration_has_a_migration_directory() -> None:
    from alembic.config import Config
    from alembic.script import ScriptDirectory

    config = Config("alembic.ini")
    script = ScriptDirectory.from_config(config)

    assert script.dir.endswith("alembic")
    assert Path(script.versions).is_dir()


class FailingCleanupThrottle:
    """Test throttle that raises AccountThrottleUnavailableError on clear()."""

    async def is_limited(self, _email: str, _client_ip: str) -> bool:
        return False

    async def record_failure(self, _email: str, _client_ip: str) -> None:
        pass

    async def clear(self, _email: str, _client_ip: str) -> None:
        raise AccountThrottleUnavailableError(
            "Login throttling is temporarily unavailable."
        )


@pytest.mark.anyio
async def test_login_cleanup_failure_revokes_new_database_session(
    isolated_session_factory: async_sessionmaker[AsyncSession],
) -> None:
    """Test that Redis cleanup failure after successful login compensatingly revokes the new session."""
    password = "a sufficiently long passphrase"
    hasher = Argon2IdPasswordHasher()
    password_hash = hasher.hash(password).value
    now = datetime.now(UTC)
    user_id = uuid4()
    email = "cleanup-failure@example.test"
    client_ip = "198.51.100.5"

    async with isolated_session_factory() as session:
        async with session.begin():
            role = RoleModel(name=Role.USER.value)
            session.add(
                UserModel(
                    id=user_id,
                    email=email,
                    password_hash=password_hash,
                    is_active=True,
                    is_verified=True,
                    created_at=now,
                    updated_at=now,
                )
            )
            session.add(role)
            await session.flush()
            session.add(UserRoleModel(user_id=user_id, role_id=role.id))

    async with isolated_session_factory() as session:
        service = IdentityAuthService(
            build_identity_unit_of_work(session),
            hasher,
            JwtAccessTokenService(
                secret="test-secret-that-is-not-used-outside-this-test",
                issuer="cubiland-test",
                audience="cubiland-test",
                lifetime=timedelta(minutes=15),
            ),
            SecureRefreshTokenService(),
            IdentityRuntimeConfig(
                access_token_lifetime=timedelta(minutes=15),
                refresh_token_lifetime=timedelta(days=30),
            ),
            SimpleNamespace(now=lambda: datetime.now(UTC)),
            account_login_throttle=FailingCleanupThrottle(),
        )

        with pytest.raises(AccountThrottleUnavailableError):
            await service.login(email, password, client_ip=client_ip)

    async with isolated_session_factory() as independent_session:
        sessions = (
            await independent_session.scalars(
                select(RefreshSessionModel).where(
                    RefreshSessionModel.user_id == user_id
                )
            )
        ).all()

        assert len(sessions) == 1
        refresh_session = sessions[0]
        assert refresh_session.revoked_at is not None
        assert refresh_session.revoked_at >= now

        session_is_valid = (
            await independent_session.scalar(
                select(RefreshSessionModel).where(
                    RefreshSessionModel.id == refresh_session.id,
                    RefreshSessionModel.revoked_at.is_(None),
                    RefreshSessionModel.expires_at > datetime.now(UTC),
                )
            )
        ) is not None

        assert session_is_valid is False


@pytest.mark.anyio
async def test_registration_verification_login_and_protected_access(
    isolated_session_factory: async_sessionmaker[AsyncSession],
) -> None:
    from src.modules.identity.infrastructure.models import (
        EmailOutboxModel,
        EmailVerificationTokenModel,
    )
    from src.modules.identity.presentation.dependencies import get_current_user

    email_provider = CapturingEmailProvider()
    hasher = Argon2IdPasswordHasher()
    token_service = build_access_token_service()
    config = IdentityRuntimeConfig(
        access_token_lifetime=timedelta(minutes=15),
        refresh_token_lifetime=timedelta(days=30),
    )
    user_id = None

    async with isolated_session_factory() as session:
        async with session.begin():
            session.add(RoleModel(name=Role.USER.value))

    async with isolated_session_factory() as session:
        service = IdentityAuthService(
            build_identity_unit_of_work(session),
            hasher,
            token_service,
            SecureRefreshTokenService(),
            config,
            SimpleNamespace(now=lambda: datetime.now(UTC)),
            email_provider=email_provider,
            api_base_url="http://testserver",
        )
        user, _profile = await service.register(
            "verification-flow@example.test",
            "a sufficiently long passphrase",
            "verification_player",
            None,
        )
        user_id = user.id.value
        assert not user.is_verified
        with pytest.raises(UnverifiedUserError):
            await service.login(
                "verification-flow@example.test",
                "a sufficiently long passphrase",
                client_ip="127.0.0.1",
            )
        with pytest.raises(UnverifiedUserError):
            await service.login(
                "VERIFICATION_PLAYER",
                "a sufficiently long passphrase",
                client_ip="127.0.0.1",
            )
        with pytest.raises(InvalidEmailVerificationTokenError):
            await service.verify_email("not-a-valid-token")

        assert len(email_provider.emails) == 1
        assert (
            "http://localhost:3000/verify-email?token=" in (email_provider.emails[0][2])
        )
        assert "POST " not in email_provider.emails[0][2]
        raw_token = re.search(
            r"/verify-email\?token=([^\s&]+)",
            email_provider.emails[0][2],
        )
        assert raw_token is not None
        outbox_message = await session.scalar(
            select(EmailOutboxModel).where(
                EmailOutboxModel.user_id == user_id,
            )
        )
        assert outbox_message is not None
        assert outbox_message.user_id == user.id.value
        assert outbox_message.sent_at is not None
        assert raw_token.group(1) not in outbox_message.encrypted_payload
        profile_record = await session.scalar(
            select(UserProfileModel).where(UserProfileModel.user_id == user_id)
        )
        role_record = await session.scalar(
            select(UserRoleModel).where(UserRoleModel.user_id == user_id)
        )
        verification_token_record = await session.scalar(
            select(EmailVerificationTokenModel).where(
                EmailVerificationTokenModel.user_id == user_id,
            )
        )
        assert profile_record is not None
        assert role_record is not None
        assert verification_token_record is not None
        await session.commit()
        await service.verify_email(raw_token.group(1))

        with pytest.raises(InvalidEmailVerificationTokenError):
            await service.verify_email(raw_token.group(1))

        verified = await service.login(
            "verification-flow@example.test",
            "a sufficiently long passphrase",
            client_ip="127.0.0.1",
        )
        assert verified.access_token
        assert verified.refresh_token
        verified_by_username = await service.login(
            " VERIFICATION_PLAYER ",
            "a sufficiently long passphrase",
            client_ip="127.0.0.1",
        )
        assert verified_by_username.access_token
        assert verified_by_username.refresh_token

        with pytest.raises(InvalidCredentialsError):
            await service.login(
                "verification_player",
                "incorrect password",
                client_ip="127.0.0.1",
            )
        with pytest.raises(InvalidCredentialsError):
            await service.login(
                "missing_player",
                "a sufficiently long passphrase",
                client_ip="127.0.0.1",
            )

        authenticated = await get_current_user(
            HTTPAuthorizationCredentials(
                scheme="Bearer",
                credentials=verified.access_token,
            ),
            session,
        )
        assert authenticated.id.value == user_id

        expired_raw_token = "expired-verification-token"
        session.add(
            EmailVerificationTokenModel(
                token_hash=hashlib.sha256(
                    expired_raw_token.encode("utf-8")
                ).hexdigest(),
                user_id=user_id,
                expires_at=datetime.now(UTC) - timedelta(seconds=1),
            )
        )
        await session.commit()
        with pytest.raises(InvalidEmailVerificationTokenError):
            await service.verify_email(expired_raw_token)


@pytest.mark.anyio
async def test_registration_username_race_rolls_back_the_losing_account(
    isolated_session_factory: async_sessionmaker[AsyncSession],
) -> None:
    from src.modules.identity.application.exceptions import (
        UsernameUnavailableError,
    )

    async with isolated_session_factory() as session:
        async with session.begin():
            session.add(RoleModel(name=Role.USER.value))

    def create_service(session: AsyncSession) -> IdentityAuthService:
        return IdentityAuthService(
            build_identity_unit_of_work(session),
            Argon2IdPasswordHasher(),
            build_access_token_service(),
            SecureRefreshTokenService(),
            IdentityRuntimeConfig(
                access_token_lifetime=timedelta(minutes=15),
                refresh_token_lifetime=timedelta(days=30),
            ),
            SimpleNamespace(now=lambda: datetime.now(UTC)),
            email_provider=CapturingEmailProvider(),
            api_base_url="http://testserver",
        )

    async with isolated_session_factory() as session:
        winner, _ = await create_service(session).register(
            "race-winner@example.test",
            "a sufficiently long passphrase",
            "contested_name",
            None,
        )

    async with isolated_session_factory() as session:
        service = create_service(session)

        # Simulate the loser of a concurrent race: its fast-path check ran
        # before the winner committed, so only the unique constraint can stop
        # it, inside the profiles adapter's write.
        async def username_looked_free(_username: str) -> bool:
            return False

        service._unit_of_work.profiles.is_username_taken = username_looked_free

        with pytest.raises(UsernameUnavailableError):
            await service.register(
                "race-loser@example.test",
                "a sufficiently long passphrase",
                " Contested_Name ",
                None,
            )

    async with isolated_session_factory() as verification_session:
        assert (
            await verification_session.scalar(
                select(UserModel).where(UserModel.email == "race-loser@example.test")
            )
            is None
        )
        profiles = (
            await verification_session.scalars(
                select(UserProfileModel).where(
                    UserProfileModel.username == "contested_name"
                )
            )
        ).all()
        assert [profile.user_id for profile in profiles] == [winner.id.value]


@pytest.mark.anyio
async def test_registration_rolls_back_after_user_flush_failure(
    isolated_session_factory: async_sessionmaker[AsyncSession],
) -> None:
    from src.modules.identity.infrastructure.models import (
        EmailOutboxModel,
        EmailVerificationTokenModel,
    )

    email = "rollback-after-flush@example.test"
    async with isolated_session_factory() as session:
        async with session.begin():
            session.add(RoleModel(name=Role.USER.value))

    async with isolated_session_factory() as session:
        unit_of_work = build_identity_unit_of_work(session)
        real_outbox_add = unit_of_work.email_outbox.add
        inserted_user_id = None

        async def fail_outbox_add(_message) -> None:
            nonlocal inserted_user_id
            persisted_user = await session.scalar(
                select(UserModel).where(UserModel.email == email)
            )
            assert persisted_user is not None
            inserted_user_id = persisted_user.id
            await real_outbox_add(_message)
            await session.flush()
            raise RuntimeError("Simulated failure before transaction commit.")

        unit_of_work.email_outbox.add = fail_outbox_add
        service = IdentityAuthService(
            unit_of_work,
            Argon2IdPasswordHasher(),
            build_access_token_service(),
            SecureRefreshTokenService(),
            IdentityRuntimeConfig(
                access_token_lifetime=timedelta(minutes=15),
                refresh_token_lifetime=timedelta(days=30),
            ),
            SimpleNamespace(now=lambda: datetime.now(UTC)),
            email_provider=CapturingEmailProvider(),
            api_base_url="http://testserver",
        )

        with pytest.raises(RuntimeError, match="Simulated failure"):
            await service.register(
                email,
                "a sufficiently long passphrase",
                "rollback_player",
                None,
            )

        assert inserted_user_id is not None
        async with isolated_session_factory() as verification_session:
            assert (
                await verification_session.scalar(
                    select(UserModel).where(UserModel.email == email)
                )
                is None
            )
            assert (
                await verification_session.scalar(
                    select(UserProfileModel).where(
                        UserProfileModel.user_id == inserted_user_id,
                    )
                )
                is None
            )
            assert (
                await verification_session.scalar(
                    select(UserRoleModel).where(
                        UserRoleModel.user_id == inserted_user_id,
                    )
                )
                is None
            )
            assert (
                await verification_session.scalar(
                    select(EmailVerificationTokenModel).where(
                        EmailVerificationTokenModel.user_id == inserted_user_id,
                    )
                )
                is None
            )
            assert (
                await verification_session.scalar(
                    select(EmailOutboxModel).where(
                        EmailOutboxModel.user_id == inserted_user_id,
                    )
                )
                is None
            )


@pytest.mark.anyio
async def test_failed_email_delivery_is_recoverable_and_verification_is_single_use(
    isolated_session_factory: async_sessionmaker[AsyncSession],
) -> None:
    from src.modules.identity.infrastructure.models import (
        EmailOutboxModel,
        EmailVerificationTokenModel,
    )

    class FlakyProvider:
        def __init__(self) -> None:
            self.fail = True
            self.attempts: list[tuple[str, str, str]] = []
            self.delivered: list[tuple[str, str, str]] = []

        async def send(self, recipient: str, subject: str, body: str) -> None:
            self.attempts.append((recipient, subject, body))
            if self.fail:
                raise EmailDeliveryError("private provider response")
            self.delivered.append((recipient, subject, body))

    class MutableClock:
        def __init__(self) -> None:
            self.value = datetime.now(UTC)

        def now(self) -> datetime:
            return max(self.value, datetime.now(UTC))

    provider = FlakyProvider()
    clock = MutableClock()
    hasher = Argon2IdPasswordHasher()
    token_service = build_access_token_service()
    config = IdentityRuntimeConfig(
        access_token_lifetime=timedelta(minutes=15),
        refresh_token_lifetime=timedelta(days=30),
    )

    async with isolated_session_factory() as session:
        async with session.begin():
            session.add(RoleModel(name=Role.USER.value))

    async with isolated_session_factory() as session:
        service = IdentityAuthService(
            build_identity_unit_of_work(session),
            hasher,
            token_service,
            SecureRefreshTokenService(),
            config,
            clock,
            email_provider=provider,
        )
        with pytest.raises(EmailDeliveryError):
            await service.register(
                "retry-flow@example.test",
                "a sufficiently long passphrase",
                "retry_flow_player",
                None,
            )

        assert len(provider.attempts) == 1
        token_match = re.search(
            r"/verify-email\?token=([^\s&]+)",
            provider.attempts[0][2],
        )
        assert token_match is not None
        raw_token = token_match.group(1)
        outbox = await session.scalar(
            select(EmailOutboxModel).where(
                EmailOutboxModel.user_id
                == await session.scalar(
                    select(UserModel.id).where(
                        UserModel.email == "retry-flow@example.test",
                    )
                )
            )
        )
        assert outbox is not None
        assert outbox.sent_at is None
        assert raw_token not in outbox.encrypted_payload
        persisted_token = await session.scalar(
            select(EmailVerificationTokenModel).where(
                EmailVerificationTokenModel.user_id == outbox.user_id,
            )
        )
        assert persisted_token is not None
        assert (
            persisted_token.token_hash
            == hashlib.sha256(raw_token.encode("utf-8")).hexdigest()
        )

        clock.value = outbox.available_at + timedelta(seconds=1)
        await session.commit()
        provider.fail = False
        dispatcher = EmailOutboxDispatcher(
            build_identity_unit_of_work(session),
            provider,
            clock,
        )
        assert await dispatcher.deliver_pending() == 1
        assert provider.delivered[0] == provider.attempts[0]

    async def verify_with_separate_session():
        async with isolated_session_factory() as session:
            service = IdentityAuthService(
                build_identity_unit_of_work(session),
                hasher,
                token_service,
                SecureRefreshTokenService(),
                config,
                clock,
                email_provider=provider,
            )
            await service.verify_email(raw_token)

    results = await asyncio.gather(
        verify_with_separate_session(),
        verify_with_separate_session(),
        return_exceptions=True,
    )
    assert sum(result is None for result in results) == 1
    assert (
        sum(
            isinstance(result, InvalidEmailVerificationTokenError) for result in results
        )
        == 1
    )


class CapturingVerificationEmailProvider:
    def __init__(self) -> None:
        self.messages: list[tuple[str, str, str]] = []

    async def send(self, recipient: str, subject: str, body: str) -> None:
        self.messages.append((recipient, subject, body))


def _verification_service(
    session: AsyncSession,
    provider: CapturingVerificationEmailProvider,
) -> IdentityAuthService:
    return IdentityAuthService(
        build_identity_unit_of_work(session),
        Argon2IdPasswordHasher(),
        build_access_token_service(),
        SecureRefreshTokenService(),
        IdentityRuntimeConfig(
            access_token_lifetime=timedelta(minutes=15),
            refresh_token_lifetime=timedelta(days=30),
        ),
        SimpleNamespace(now=lambda: datetime.now(UTC)),
        email_provider=provider,
    )


async def _create_unverified_test_user(
    session_factory: async_sessionmaker[AsyncSession],
    email: str,
) -> UUID:
    user_id = uuid4()
    now = datetime.now(UTC)
    async with session_factory() as session:
        async with session.begin():
            session.add(
                UserModel(
                    id=user_id,
                    email=email,
                    password_hash="$argon2id$test",
                    is_active=True,
                    is_verified=False,
                    created_at=now,
                    updated_at=now,
                )
            )
    return user_id


def _raw_verification_token(body: str) -> str:
    match = re.search(r"/verify-email\?token=([^\s&]+)", body)
    assert match is not None
    return match.group(1)


@pytest.mark.anyio
async def test_resend_invalidates_previous_token_and_preserves_non_enumerating_behavior(
    isolated_session_factory: async_sessionmaker[AsyncSession],
) -> None:
    from src.modules.identity.infrastructure.models import (
        EmailOutboxModel,
        EmailVerificationTokenModel,
    )

    email = "resend-lifecycle@example.test"
    user_id = await _create_unverified_test_user(isolated_session_factory, email)
    provider = CapturingVerificationEmailProvider()

    async with isolated_session_factory() as session:
        first_message_id = await _verification_service(
            session,
            provider,
        ).resend_verification(email)
    assert first_message_id is not None
    first_token = _raw_verification_token(provider.messages[-1][2])

    async with isolated_session_factory() as session:
        second_message_id = await _verification_service(
            session,
            provider,
        ).resend_verification(email)
    assert second_message_id is not None
    async with isolated_session_factory() as session:
        service = _verification_service(session, provider)
        with pytest.raises(InvalidEmailVerificationTokenError):
            await service.verify_email(first_token)
        second_token = _raw_verification_token(provider.messages[-1][2])
        await service.verify_email(second_token)
        assert await service.resend_verification(email) is None
        assert await service.resend_verification("missing@example.test") is None

    async with isolated_session_factory() as session:
        tokens = list(
            (
                await session.scalars(
                    select(EmailVerificationTokenModel).where(
                        EmailVerificationTokenModel.user_id == user_id
                    )
                )
            ).all()
        )
        outbox_records = list(
            (
                await session.scalars(
                    select(EmailOutboxModel).where(EmailOutboxModel.user_id == user_id)
                )
            ).all()
        )
        user = await session.get(UserModel, user_id)

    assert len(tokens) == 2
    assert all(token.consumed_at is not None for token in tokens)
    assert len(outbox_records) == 2
    assert all(record.status == "sent" for record in outbox_records)
    for recipient, _subject, body in provider.messages:
        assert recipient == email
        raw_token = _raw_verification_token(body)
        assert all(
            raw_token not in record.encrypted_payload for record in outbox_records
        )
        assert hashlib.sha256(raw_token.encode("utf-8")).hexdigest() in {
            token.token_hash for token in tokens
        }
    assert user is not None and user.is_verified


@pytest.mark.anyio
async def test_concurrent_resends_leave_only_the_last_token_usable(
    isolated_session_factory: async_sessionmaker[AsyncSession],
) -> None:
    from src.modules.identity.infrastructure.models import (
        EmailVerificationTokenModel,
    )

    email = "parallel-resend@example.test"
    user_id = await _create_unverified_test_user(isolated_session_factory, email)
    provider = CapturingVerificationEmailProvider()

    async def resend() -> UUID | None:
        async with isolated_session_factory() as session:
            return await _verification_service(
                session,
                provider,
            ).resend_verification(email)

    message_ids = await asyncio.gather(resend(), resend(), resend())
    assert all(message_id is not None for message_id in message_ids)

    async with isolated_session_factory() as session:
        tokens = list(
            (
                await session.scalars(
                    select(EmailVerificationTokenModel).where(
                        EmailVerificationTokenModel.user_id == user_id
                    )
                )
            ).all()
        )
    active_tokens = [token for token in tokens if token.consumed_at is None]
    assert len(tokens) == 3
    assert len(active_tokens) == 1

    raw_tokens = [_raw_verification_token(message[2]) for message in provider.messages]
    active_hashes = {token.token_hash for token in active_tokens}
    assert (
        sum(
            hashlib.sha256(raw_token.encode("utf-8")).hexdigest() in active_hashes
            for raw_token in raw_tokens
        )
        == 1
    )


@pytest.mark.anyio
async def test_concurrent_verification_and_resend_are_serialized(
    isolated_session_factory: async_sessionmaker[AsyncSession],
) -> None:
    from src.modules.identity.infrastructure.models import (
        EmailVerificationTokenModel,
    )

    email = "verify-resend-race@example.test"
    user_id = await _create_unverified_test_user(isolated_session_factory, email)
    raw_token = "concurrent-verification-token"
    async with isolated_session_factory() as session:
        async with session.begin():
            session.add(
                EmailVerificationTokenModel(
                    token_hash=hashlib.sha256(raw_token.encode("utf-8")).hexdigest(),
                    user_id=user_id,
                    expires_at=datetime.now(UTC) + timedelta(hours=24),
                )
            )

    provider = CapturingVerificationEmailProvider()

    async def verify() -> None:
        async with isolated_session_factory() as session:
            await _verification_service(session, provider).verify_email(raw_token)

    async def resend() -> UUID | None:
        async with isolated_session_factory() as session:
            return await _verification_service(
                session,
                provider,
            ).resend_verification(email)

    verify_result, resend_result = await asyncio.gather(
        verify(),
        resend(),
        return_exceptions=True,
    )
    assert verify_result is None or isinstance(
        verify_result, InvalidEmailVerificationTokenError
    )

    async with isolated_session_factory() as session:
        user = await session.get(UserModel, user_id)
        tokens = list(
            (
                await session.scalars(
                    select(EmailVerificationTokenModel).where(
                        EmailVerificationTokenModel.user_id == user_id
                    )
                )
            ).all()
        )
    assert user is not None
    active_tokens = [token for token in tokens if token.consumed_at is None]
    if verify_result is None:
        assert resend_result is None
        assert user.is_verified
        assert not active_tokens
    else:
        assert isinstance(resend_result, UUID)
        assert not user.is_verified
        assert len(active_tokens) == 1


@pytest.mark.anyio
async def test_outbox_failure_rolls_back_resend_token_invalidation_and_creation(
    isolated_session_factory: async_sessionmaker[AsyncSession],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    from src.modules.identity.infrastructure.email_outbox_repository import (
        SqlAlchemyEmailOutboxRepository,
    )
    from src.modules.identity.infrastructure.models import (
        EmailOutboxModel,
        EmailVerificationTokenModel,
    )

    email = "resend-rollback@example.test"
    user_id = await _create_unverified_test_user(isolated_session_factory, email)
    provider = CapturingVerificationEmailProvider()

    async with isolated_session_factory() as session:
        message_id = await _verification_service(
            session,
            provider,
        ).resend_verification(email)
    assert message_id is not None

    async def fail_outbox_add(_repository, _message) -> None:
        raise RuntimeError("outbox insert failed")

    monkeypatch.setattr(SqlAlchemyEmailOutboxRepository, "add", fail_outbox_add)
    with pytest.raises(RuntimeError, match="outbox insert failed"):
        async with isolated_session_factory() as session:
            await _verification_service(
                session,
                provider,
            ).resend_verification(email)

    async with isolated_session_factory() as session:
        tokens = list(
            (
                await session.scalars(
                    select(EmailVerificationTokenModel).where(
                        EmailVerificationTokenModel.user_id == user_id
                    )
                )
            ).all()
        )
        outbox_records = list(
            (
                await session.scalars(
                    select(EmailOutboxModel).where(EmailOutboxModel.user_id == user_id)
                )
            ).all()
        )
    assert len(tokens) == 1
    assert tokens[0].consumed_at is None
    assert len(outbox_records) == 1


@pytest.mark.anyio
async def test_valid_verification_token_for_verified_account_is_consumed(
    isolated_session_factory: async_sessionmaker[AsyncSession],
) -> None:
    from src.modules.identity.infrastructure.models import (
        EmailVerificationTokenModel,
    )

    email = "already-verified@example.test"
    user_id = uuid4()
    raw_token = "valid-token-for-verified-account"
    now = datetime.now(UTC)
    async with isolated_session_factory() as session:
        async with session.begin():
            session.add(
                UserModel(
                    id=user_id,
                    email=email,
                    password_hash="$argon2id$test",
                    is_active=True,
                    is_verified=True,
                    created_at=now,
                    updated_at=now,
                )
            )
            await session.flush()
            session.add(
                EmailVerificationTokenModel(
                    token_hash=hashlib.sha256(raw_token.encode("utf-8")).hexdigest(),
                    user_id=user_id,
                    expires_at=now + timedelta(hours=24),
                )
            )

    async with isolated_session_factory() as session:
        await _verification_service(
            session,
            CapturingVerificationEmailProvider(),
        ).verify_email(raw_token)

    async with isolated_session_factory() as session:
        user = await session.get(UserModel, user_id)
        token = await session.get(
            EmailVerificationTokenModel,
            hashlib.sha256(raw_token.encode("utf-8")).hexdigest(),
        )
    assert user is not None and user.is_verified
    assert token is not None and token.consumed_at is not None


@pytest.mark.anyio
async def test_verification_failure_rolls_back_account_and_token_updates(
    isolated_session_factory: async_sessionmaker[AsyncSession],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    from src.modules.identity.infrastructure.models import (
        EmailVerificationTokenModel,
    )
    from src.modules.identity.infrastructure.repositories import (
        SqlAlchemyEmailVerificationTokenRepository,
    )

    email = "verification-rollback@example.test"
    user_id = await _create_unverified_test_user(isolated_session_factory, email)
    raw_token = "verification-rollback-token"
    async with isolated_session_factory() as session:
        async with session.begin():
            session.add(
                EmailVerificationTokenModel(
                    token_hash=hashlib.sha256(raw_token.encode("utf-8")).hexdigest(),
                    user_id=user_id,
                    expires_at=datetime.now(UTC) + timedelta(hours=24),
                )
            )

    async def fail_token_update(_repository, _token) -> None:
        raise RuntimeError("token update failed")

    monkeypatch.setattr(
        SqlAlchemyEmailVerificationTokenRepository,
        "update",
        fail_token_update,
    )
    with pytest.raises(RuntimeError, match="token update failed"):
        async with isolated_session_factory() as session:
            await _verification_service(
                session,
                CapturingVerificationEmailProvider(),
            ).verify_email(raw_token)

    async with isolated_session_factory() as session:
        user = await session.get(UserModel, user_id)
        token = await session.get(
            EmailVerificationTokenModel,
            hashlib.sha256(raw_token.encode("utf-8")).hexdigest(),
        )
    assert user is not None and not user.is_verified
    assert token is not None and token.consumed_at is None


@pytest.mark.anyio
async def test_outbox_claim_is_exclusive_and_expired_lease_can_be_reclaimed(
    isolated_session_factory: async_sessionmaker[AsyncSession],
) -> None:
    from src.modules.identity.application.email_outbox import EmailDeliveryMessage
    from src.modules.identity.infrastructure.email_outbox_repository import (
        SqlAlchemyEmailOutboxRepository,
    )
    from src.modules.identity.infrastructure.models import EmailOutboxModel

    user_id = await _create_unverified_test_user(
        isolated_session_factory,
        "email-outbox-lease@example.test",
    )
    message_id = uuid4()
    first_lease_token = uuid4()
    second_lease_token = uuid4()
    lease = timedelta(minutes=1)
    message = EmailDeliveryMessage(
        message_id,
        user_id,
        "email-outbox-lease@example.test",
        "Verify",
        "encrypted token payload",
    )

    async with isolated_session_factory() as session:
        async with session.begin():
            await SqlAlchemyEmailOutboxRepository(session).add(message)

    async with isolated_session_factory() as session:
        inserted = await session.get(EmailOutboxModel, message_id)
        assert inserted is not None
        now = max(datetime.now(UTC), inserted.available_at)

    async with isolated_session_factory() as first_session:
        async with first_session.begin():
            claimed = await SqlAlchemyEmailOutboxRepository(first_session).claim(
                message_id,
                at=now + timedelta(seconds=1),
                lease=lease,
                lease_token=first_lease_token,
            )
            assert claimed is not None
            assert claimed.attempt_count == 1

            async with isolated_session_factory() as competing_session:
                async with competing_session.begin():
                    duplicate_claim = await SqlAlchemyEmailOutboxRepository(
                        competing_session
                    ).claim(
                        message_id,
                        at=now + timedelta(seconds=1),
                        lease=lease,
                        lease_token=uuid4(),
                    )
            assert duplicate_claim is None

    expired_at = now + lease + timedelta(seconds=2)
    async with isolated_session_factory() as session:
        async with session.begin():
            repository = SqlAlchemyEmailOutboxRepository(session)
            assert (
                await repository.mark_sent(
                    message_id,
                    at=expired_at,
                    lease_token=first_lease_token,
                )
                is False
            )
            assert (
                await repository.record_failure(
                    message_id,
                    at=expired_at,
                    lease_token=first_lease_token,
                    next_attempt_at=expired_at + timedelta(minutes=1),
                    error_code="stale_worker",
                )
                is False
            )
            reclaimed = await repository.claim(
                message_id,
                at=expired_at,
                lease=lease,
                lease_token=second_lease_token,
            )
            assert reclaimed is not None
            assert reclaimed.attempt_count == 2
            assert await repository.mark_sent(
                message_id,
                at=expired_at + timedelta(seconds=1),
                lease_token=second_lease_token,
            )

    async with isolated_session_factory() as session:
        record = await session.get(EmailOutboxModel, message_id)
    assert record is not None
    assert record.status == "sent"
    assert record.attempt_count == 2


@pytest.mark.anyio
async def test_concurrent_outbox_worker_claims_are_exclusive(
    isolated_session_factory: async_sessionmaker[AsyncSession],
) -> None:
    from src.modules.identity.application.email_outbox import EmailDeliveryMessage
    from src.modules.identity.infrastructure.email_outbox_repository import (
        SqlAlchemyEmailOutboxRepository,
    )

    user_id = await _create_unverified_test_user(
        isolated_session_factory,
        "concurrent-outbox-claim@example.test",
    )
    message_id = uuid4()
    async with isolated_session_factory() as session:
        async with session.begin():
            await SqlAlchemyEmailOutboxRepository(session).add(
                EmailDeliveryMessage(
                    message_id,
                    user_id,
                    "concurrent-outbox-claim@example.test",
                    "Verify",
                    "payload",
                )
            )

    from src.modules.identity.infrastructure.models import EmailOutboxModel

    async with isolated_session_factory() as session:
        inserted = await session.get(EmailOutboxModel, message_id)
        assert inserted is not None
        now = max(datetime.now(UTC), inserted.available_at)

    first_claimed = asyncio.Event()
    release_first = asyncio.Event()

    async def claim_and_hold(lease_token: UUID, *, hold: bool) -> object:
        async with isolated_session_factory() as session:
            async with session.begin():
                claimed = await SqlAlchemyEmailOutboxRepository(session).claim(
                    message_id,
                    at=now + timedelta(seconds=1),
                    lease=timedelta(minutes=1),
                    lease_token=lease_token,
                )
                if hold:
                    first_claimed.set()
                    await release_first.wait()
                return claimed

    first_task = asyncio.create_task(claim_and_hold(uuid4(), hold=True))
    try:
        await asyncio.wait_for(first_claimed.wait(), timeout=5)
        second_result = await asyncio.wait_for(
            claim_and_hold(uuid4(), hold=False),
            timeout=5,
        )
    finally:
        release_first.set()
    first_result = await first_task

    assert first_result is not None
    assert second_result is None


@pytest.mark.anyio
async def test_expired_outbox_lease_at_attempt_limit_is_terminal(
    isolated_session_factory: async_sessionmaker[AsyncSession],
) -> None:
    from sqlalchemy import update

    from src.modules.identity.application.email_outbox import (
        MAX_EMAIL_DELIVERY_ATTEMPTS,
        EmailDeliveryMessage,
    )
    from src.modules.identity.infrastructure.email_outbox_repository import (
        SqlAlchemyEmailOutboxRepository,
    )
    from src.modules.identity.infrastructure.models import EmailOutboxModel

    user_id = await _create_unverified_test_user(
        isolated_session_factory,
        "exhausted-outbox-lease@example.test",
    )
    message_id = uuid4()
    async with isolated_session_factory() as session:
        async with session.begin():
            await SqlAlchemyEmailOutboxRepository(session).add(
                EmailDeliveryMessage(
                    message_id,
                    user_id,
                    "exhausted-outbox-lease@example.test",
                    "Verify",
                    "payload",
                )
            )

    now = datetime.now(UTC)
    async with isolated_session_factory() as session:
        async with session.begin():
            await session.execute(
                update(EmailOutboxModel)
                .where(EmailOutboxModel.id == message_id)
                .values(
                    status="processing",
                    attempt_count=MAX_EMAIL_DELIVERY_ATTEMPTS,
                    lease_token=uuid4(),
                    lease_expires_at=now - timedelta(seconds=1),
                )
            )

    async with isolated_session_factory() as session:
        async with session.begin():
            repository = SqlAlchemyEmailOutboxRepository(session)
            assert await repository.list_pending_ids(10, at=now) == []
            assert (
                await repository.claim(
                    message_id,
                    at=now,
                    lease=timedelta(minutes=1),
                    lease_token=uuid4(),
                )
                is None
            )

    async with isolated_session_factory() as session:
        record = await session.get(EmailOutboxModel, message_id)
    assert record is not None
    assert record.status == "failed"
    assert record.failed_at == now
    assert record.last_error_code == "delivery_attempts_exhausted"
    assert record.lease_token is None
    assert record.lease_expires_at is None


@pytest.mark.anyio
async def test_duplicate_outbox_delivery_is_idempotent(
    isolated_session_factory: async_sessionmaker[AsyncSession],
) -> None:
    from src.modules.identity.application.email_outbox import EmailDeliveryMessage
    from src.modules.identity.infrastructure.email_outbox_repository import (
        SqlAlchemyEmailOutboxRepository,
    )
    from src.modules.identity.infrastructure.models import EmailOutboxModel

    user_id = await _create_unverified_test_user(
        isolated_session_factory,
        "duplicate-outbox-delivery@example.test",
    )
    message_id = uuid4()
    async with isolated_session_factory() as session:
        async with session.begin():
            await SqlAlchemyEmailOutboxRepository(session).add(
                EmailDeliveryMessage(
                    message_id,
                    user_id,
                    "duplicate-outbox-delivery@example.test",
                    "Verify",
                    "payload",
                )
            )

    provider = CapturingVerificationEmailProvider()

    async def deliver() -> bool:
        async with isolated_session_factory() as session:
            dispatcher = EmailOutboxDispatcher(
                build_identity_unit_of_work(session),
                provider,
                SimpleNamespace(now=lambda: datetime.now(UTC)),
            )
            return await dispatcher.deliver(message_id)

    assert await deliver()
    assert not await deliver()
    assert len(provider.messages) == 1
    async with isolated_session_factory() as session:
        record = await session.get(EmailOutboxModel, message_id)
    assert record is not None and record.status == "sent"


@pytest.mark.anyio
async def test_pending_outbox_recovery_scan_publishes_message_ids(
    isolated_engine: AsyncEngine,
    isolated_session_factory: async_sessionmaker[AsyncSession],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    from importlib import import_module

    from sqlalchemy.pool import NullPool

    from src.infrastructure.celery_app import email_tasks
    from src.modules.identity.application.email_outbox import EmailDeliveryMessage
    from src.modules.identity.infrastructure.email_outbox_repository import (
        SqlAlchemyEmailOutboxRepository,
    )

    email = "outbox-recovery@example.test"
    user_id = await _create_unverified_test_user(isolated_session_factory, email)
    message_id = uuid4()
    async with isolated_session_factory() as session:
        async with session.begin():
            await SqlAlchemyEmailOutboxRepository(session).add(
                EmailDeliveryMessage(
                    message_id,
                    user_id,
                    email,
                    "Verify",
                    "verification payload",
                )
            )

    published: list[tuple[str, list[str], str]] = []

    def capture_send_task(task_name: str, *, args: list[str], queue: str) -> None:
        published.append((task_name, args, queue))

    scan_engine = create_async_engine(isolated_engine.url, poolclass=NullPool)
    scan_session_factory = async_sessionmaker(
        scan_engine,
        class_=AsyncSession,
        autoflush=False,
        expire_on_commit=False,
    )
    engine_module = import_module("src.infrastructure.database.engine")
    monkeypatch.setattr(engine_module, "SessionFactory", scan_session_factory)
    monkeypatch.setattr(engine_module, "engine", SimpleNamespace(dispose=AsyncMock()))
    monkeypatch.setattr(email_tasks.app, "send_task", capture_send_task)

    assert await asyncio.to_thread(email_tasks.scan_pending_email_outbox.run) == 1
    assert published == [
        (
            "identity.email_outbox.deliver",
            [str(message_id)],
            settings.celery_task_default_queue,
        )
    ]
    await scan_engine.dispose()


@pytest.mark.anyio
async def test_password_reset_token_repository_round_trips_and_consumes_atomically(
    isolated_session_factory: async_sessionmaker[AsyncSession],
) -> None:
    import hashlib

    from src.modules.identity.domain import PasswordResetToken
    from src.modules.identity.infrastructure.models import PasswordResetTokenModel
    from src.modules.identity.infrastructure.repositories import (
        SqlAlchemyPasswordResetTokenRepository,
    )
    from src.shared.domain import UserId

    raw_token = "raw-password-reset-token-for-persistence-test"
    token_hash = hashlib.sha256(raw_token.encode("utf-8")).hexdigest()
    user_id = await _create_unverified_test_user(
        isolated_session_factory,
        "password-reset-persistence@example.test",
    )
    created_at = datetime.now(UTC)
    expires_at = created_at + timedelta(minutes=15)
    consumed_at = created_at + timedelta(minutes=1)
    token = PasswordResetToken.create(
        token_hash,
        UserId(user_id),
        expires_at,
        created_at=created_at,
    )

    async with isolated_session_factory() as session:
        async with session.begin():
            await SqlAlchemyPasswordResetTokenRepository(session).add(token)

    async with isolated_session_factory() as session:
        async with session.begin():
            repository = SqlAlchemyPasswordResetTokenRepository(session)
            persisted = await repository.get_by_token_hash(token_hash)

            assert persisted is not None
            assert persisted.user_id == UserId(user_id)
            assert persisted.created_at == created_at
            assert persisted.expires_at == expires_at
            assert persisted.consumed_at is None
            assert raw_token not in persisted.token_hash
            assert await repository.consume(persisted, at=consumed_at)

    async with isolated_session_factory() as session:
        record = await session.get(PasswordResetTokenModel, token_hash)

    assert record is not None
    assert record.created_at == created_at
    assert record.expires_at == expires_at
    assert record.consumed_at == consumed_at


@pytest.mark.anyio
async def test_password_reset_token_consumption_allows_only_one_concurrent_winner(
    isolated_session_factory: async_sessionmaker[AsyncSession],
) -> None:
    import hashlib

    from src.modules.identity.domain import PasswordResetToken
    from src.modules.identity.infrastructure.repositories import (
        SqlAlchemyPasswordResetTokenRepository,
    )
    from src.shared.domain import UserId

    token_hash = hashlib.sha256(b"concurrent-password-reset").hexdigest()
    user_id = await _create_unverified_test_user(
        isolated_session_factory,
        "password-reset-concurrency@example.test",
    )
    created_at = datetime.now(UTC)
    expires_at = created_at + timedelta(minutes=15)
    at = created_at + timedelta(minutes=1)
    token = PasswordResetToken.create(
        token_hash,
        UserId(user_id),
        expires_at,
        created_at=created_at,
    )
    async with isolated_session_factory() as session:
        async with session.begin():
            await SqlAlchemyPasswordResetTokenRepository(session).add(token)

    ready = asyncio.Event()
    loaded_count = 0

    async def consume_once() -> tuple[bool, datetime | None]:
        nonlocal loaded_count
        async with isolated_session_factory() as session:
            async with session.begin():
                repository = SqlAlchemyPasswordResetTokenRepository(session)
                persisted = await repository.get_by_token_hash(token_hash)
                assert persisted is not None
                loaded_count += 1
                if loaded_count == 2:
                    ready.set()
                await asyncio.wait_for(ready.wait(), timeout=5)
                consumed = await repository.consume(persisted, at=at)
                return consumed, persisted.consumed_at

    results = await asyncio.gather(consume_once(), consume_once())

    assert sorted(consumed for consumed, _ in results) == [False, True]
    assert all(consumed_at is None for consumed, consumed_at in results if not consumed)
    assert all(consumed_at == at for consumed, consumed_at in results if consumed)


@pytest.mark.anyio
async def test_password_reset_token_database_constraints_and_account_cascade(
    isolated_session_factory: async_sessionmaker[AsyncSession],
) -> None:
    import hashlib

    from sqlalchemy import delete
    from sqlalchemy.exc import IntegrityError

    from src.modules.identity.domain import PasswordResetToken
    from src.modules.identity.infrastructure.models import PasswordResetTokenModel
    from src.modules.identity.infrastructure.repositories import (
        SqlAlchemyPasswordResetTokenRepository,
    )
    from src.shared.domain import UserId

    now = datetime.now(UTC)
    orphan = PasswordResetToken.create(
        hashlib.sha256(b"orphan-password-reset").hexdigest(),
        UserId(uuid4()),
        now + timedelta(minutes=15),
        created_at=now,
    )
    async with isolated_session_factory() as session:
        with pytest.raises(IntegrityError):
            async with session.begin():
                await SqlAlchemyPasswordResetTokenRepository(session).add(orphan)
                await session.flush()

    user_id = await _create_unverified_test_user(
        isolated_session_factory,
        "password-reset-constraint@example.test",
    )
    async with isolated_session_factory() as session:
        with pytest.raises(IntegrityError):
            async with session.begin():
                session.add(
                    PasswordResetTokenModel(
                        token_hash="g" * 64,
                        user_id=user_id,
                        created_at=now,
                        expires_at=now + timedelta(minutes=15),
                    )
                )
                await session.flush()

    invalid_timestamps = (
        (now, now),
        (now, now + timedelta(minutes=15), now + timedelta(minutes=15)),
    )
    for index, timestamps in enumerate(invalid_timestamps):
        created_at, expires_at, *consumed_at = timestamps
        async with isolated_session_factory() as session:
            with pytest.raises(IntegrityError):
                async with session.begin():
                    session.add(
                        PasswordResetTokenModel(
                            token_hash=hashlib.sha256(
                                f"invalid-timestamp-{index}".encode("utf-8")
                            ).hexdigest(),
                            user_id=user_id,
                            created_at=created_at,
                            expires_at=expires_at,
                            consumed_at=consumed_at[0] if consumed_at else None,
                        )
                    )
                    await session.flush()

    token_hash = hashlib.sha256(b"cascade-password-reset").hexdigest()
    token = PasswordResetToken.create(
        token_hash,
        UserId(user_id),
        now + timedelta(minutes=15),
        created_at=now,
    )
    async with isolated_session_factory() as session:
        async with session.begin():
            await SqlAlchemyPasswordResetTokenRepository(session).add(token)
    async with isolated_session_factory() as session:
        async with session.begin():
            await session.execute(delete(UserModel).where(UserModel.id == user_id))
    async with isolated_session_factory() as session:
        assert await session.get(PasswordResetTokenModel, token_hash) is None


@pytest.mark.anyio
async def test_concurrent_password_reset_requests_leave_one_active_token(
    isolated_session_factory: async_sessionmaker[AsyncSession],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    import asyncio

    from cryptography.fernet import Fernet
    from pydantic import SecretStr
    from sqlalchemy import select

    from src.modules.identity.application.auth_service import IdentityAuthService
    from src.modules.identity.domain.value_objects.password_hash import PasswordHash
    from src.modules.identity.infrastructure.email_outbox_repository import (
        SqlAlchemyEmailOutboxRepository,
    )
    from src.modules.identity.infrastructure.models import (
        EmailOutboxModel,
        PasswordResetTokenModel,
    )

    class TestPasswordHasher:
        def hash(self, password: str) -> PasswordHash:
            return PasswordHash(f"hashed:{password}")

        def verify(self, _password: str, _password_hash: PasswordHash) -> bool:
            return False

        def needs_rehash(self, _password_hash: PasswordHash) -> bool:
            return False

    user_id = await _create_unverified_test_user(
        isolated_session_factory,
        "concurrent-reset-request@example.test",
    )
    encryption_key = Fernet.generate_key()
    monkeypatch.setattr(
        settings,
        "email_outbox_encryption_key",
        SecretStr(encryption_key.decode("ascii")),
    )

    async def request_reset() -> None:
        async with isolated_session_factory() as session:
            service = IdentityAuthService(
                build_identity_unit_of_work(session),
                TestPasswordHasher(),
                SimpleNamespace(),
                SimpleNamespace(),
                SimpleNamespace(password_reset_token_lifetime=timedelta(minutes=15)),
                SimpleNamespace(now=lambda: datetime.now(UTC)),
                email_provider=CapturingEmailProvider(),
            )
            await service.request_password_reset(
                "concurrent-reset-request@example.test"
            )

    await asyncio.gather(request_reset(), request_reset())

    async with isolated_session_factory() as session:
        tokens = (
            await session.scalars(
                select(PasswordResetTokenModel).where(
                    PasswordResetTokenModel.user_id == user_id
                )
            )
        ).all()
        messages = (
            await session.scalars(
                select(EmailOutboxModel).where(EmailOutboxModel.user_id == user_id)
            )
        ).all()

    now = datetime.now(UTC)
    active = [
        token
        for token in tokens
        if token.consumed_at is None and token.expires_at > now
    ]
    assert len(tokens) == 2
    assert len(active) == 1
    assert len(messages) == 2
    cipher = SqlAlchemyEmailOutboxRepository(session)._cipher()
    for message in messages:
        plaintext = cipher.decrypt(message.encrypted_payload.encode("ascii")).decode(
            "utf-8"
        )
        assert "concurrent-reset-request@example.test" in plaintext
        assert plaintext not in message.encrypted_payload


@pytest.mark.anyio
async def test_password_reset_outbox_persistence_failure_rolls_back_token(
    isolated_session_factory: async_sessionmaker[AsyncSession],
) -> None:
    from src.modules.identity.application.exceptions import (
        PasswordResetOutboxPersistenceError,
    )
    from src.modules.identity.infrastructure.models import PasswordResetTokenModel

    email = "password-reset-outbox-failure@example.test"
    user_id = await _create_unverified_test_user(isolated_session_factory, email)

    class FailingOutbox:
        async def add(self, _message) -> None:
            return None

    class FailingOutboxUnitOfWork(SqlAlchemyIdentityUnitOfWork):
        def __init__(self, session: AsyncSession) -> None:
            super().__init__(session, _account_profiles(session))
            self.email_outbox = FailingOutbox()

        async def flush(self) -> None:
            raise RuntimeError("sensitive database failure detail")

    class TestPasswordHasher:
        def hash(self, password: str) -> PasswordHash:
            return PasswordHash(f"hashed:{password}")

        def verify(self, _password: str, _password_hash: PasswordHash) -> bool:
            return False

        def needs_rehash(self, _password_hash: PasswordHash) -> bool:
            return False

    async with isolated_session_factory() as session:
        service = IdentityAuthService(
            FailingOutboxUnitOfWork(session),
            TestPasswordHasher(),
            SimpleNamespace(),
            SimpleNamespace(),
            SimpleNamespace(password_reset_token_lifetime=timedelta(minutes=15)),
            SimpleNamespace(now=lambda: datetime.now(UTC)),
        )
        with pytest.raises(PasswordResetOutboxPersistenceError) as error:
            await service.request_password_reset(email)
        assert str(error.value) == ""

    async with isolated_session_factory() as session:
        tokens = (
            await session.scalars(
                select(PasswordResetTokenModel).where(
                    PasswordResetTokenModel.user_id == user_id
                )
            )
        ).all()
    assert tokens == []


@pytest.mark.anyio
async def test_password_reset_email_uses_shared_outbox_scan_and_dispatch(
    isolated_engine: AsyncEngine,
    isolated_session_factory: async_sessionmaker[AsyncSession],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    from importlib import import_module

    from cryptography.fernet import Fernet
    from pydantic import SecretStr
    from sqlalchemy.pool import NullPool

    from src.infrastructure.celery_app import email_tasks
    from src.modules.identity.infrastructure.models import EmailOutboxModel

    email = "password-reset-outbox@example.test"
    user_id = await _create_unverified_test_user(isolated_session_factory, email)
    monkeypatch.setattr(
        settings,
        "email_outbox_encryption_key",
        SecretStr(Fernet.generate_key().decode("ascii")),
    )
    frontend_url = "https://frontend.cubiland.example"

    class TestPasswordHasher:
        def hash(self, password: str) -> PasswordHash:
            return PasswordHash(f"hashed:{password}")

        def verify(self, _password: str, _password_hash: PasswordHash) -> bool:
            return False

        def needs_rehash(self, _password_hash: PasswordHash) -> bool:
            return False

    async with isolated_session_factory() as session:
        service = IdentityAuthService(
            build_identity_unit_of_work(session),
            TestPasswordHasher(),
            SimpleNamespace(),
            SimpleNamespace(),
            SimpleNamespace(password_reset_token_lifetime=timedelta(minutes=37)),
            SimpleNamespace(now=lambda: datetime.now(UTC)),
            frontend_url=frontend_url,
        )
        await service.request_password_reset(email)

    async with isolated_session_factory() as session:
        message = await session.scalar(
            select(EmailOutboxModel).where(EmailOutboxModel.user_id == user_id)
        )
    assert message is not None

    published: list[tuple[str, list[str], str]] = []

    def capture_send_task(task_name: str, *, args: list[str], queue: str) -> None:
        published.append((task_name, args, queue))

    scan_engine = create_async_engine(isolated_engine.url, poolclass=NullPool)
    scan_session_factory = async_sessionmaker(
        scan_engine,
        class_=AsyncSession,
        autoflush=False,
        expire_on_commit=False,
    )
    engine_module = import_module("src.infrastructure.database.engine")
    monkeypatch.setattr(engine_module, "SessionFactory", scan_session_factory)
    monkeypatch.setattr(engine_module, "engine", SimpleNamespace(dispose=AsyncMock()))
    monkeypatch.setattr(email_tasks.app, "send_task", capture_send_task)

    assert await asyncio.to_thread(email_tasks.scan_pending_email_outbox.run) == 1
    assert published == [
        (
            "identity.email_outbox.deliver",
            [str(message.id)],
            settings.celery_task_default_queue,
        )
    ]

    provider = CapturingEmailProvider()
    async with isolated_session_factory() as session:
        dispatcher = EmailOutboxDispatcher(
            build_identity_unit_of_work(session),
            provider,
            SimpleNamespace(now=lambda: datetime.now(UTC)),
        )
        assert await dispatcher.deliver(message.id)

    assert len(provider.emails) == 1
    delivered_body = provider.emails[0][2]
    assert f"{frontend_url}/reset-password?token=" in delivered_body
    assert "expires in 37 minutes" in delivered_body
    await scan_engine.dispose()


@pytest.mark.anyio
async def test_concurrent_password_reset_requests_maintain_one_active_token(
    isolated_session_factory: async_sessionmaker[AsyncSession],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    import asyncio
    import json
    from contextlib import asynccontextmanager
    from types import SimpleNamespace
    from urllib.parse import parse_qs, urlparse

    from cryptography.fernet import Fernet
    from pydantic import SecretStr
    from sqlalchemy import select

    from src.modules.identity.application.auth_service import IdentityAuthService
    from src.modules.identity.domain.value_objects.password_hash import PasswordHash
    from src.modules.identity.infrastructure.email_outbox_repository import (
        SqlAlchemyEmailOutboxRepository,
    )
    from src.modules.identity.infrastructure.models import (
        EmailOutboxModel,
        PasswordResetTokenModel,
    )
    from src.modules.identity.infrastructure.repositories import (
        SqlAlchemyUserRepository,
    )

    email = "concurrent-reset@example.test"
    user_id = await _create_unverified_test_user(isolated_session_factory, email)
    monkeypatch.setattr(
        settings,
        "email_outbox_encryption_key",
        SecretStr(Fernet.generate_key().decode("ascii")),
    )

    class TestPasswordHasher:
        def hash(self, password: str) -> PasswordHash:
            return PasswordHash(f"hashed:{password}")

        def verify(self, _password: str, _password_hash: PasswordHash) -> bool:
            return False

        def needs_rehash(self, _password_hash: PasswordHash) -> bool:
            return False

    first_time = datetime.now(UTC)
    clock_calls: list[tuple[str, datetime]] = []
    lock_acquisitions: list[str] = []
    execution_events: list[tuple[str, str]] = []
    second_before_lock = asyncio.Event()
    release_second_lock = asyncio.Event()
    first_account_lock_acquired = asyncio.Event()
    session_ids: set[int] = set()
    production_calls: list[str] = []
    tasks: list[asyncio.Task[None]] = []

    async def wait_for_event_or_task(
        event: asyncio.Event,
        task: asyncio.Task[None],
        event_name: str,
    ) -> None:
        event_task = asyncio.create_task(event.wait())
        try:
            done, _ = await asyncio.wait(
                (event_task, task),
                timeout=10,
                return_when=asyncio.FIRST_COMPLETED,
            )
            if task in done:
                result = task.result()
                if isinstance(result, BaseException):
                    raise result
                if not event.is_set():
                    raise AssertionError(
                        f"Password-reset request completed before signaling {event_name}."
                    )
            if not done:
                raise AssertionError(
                    f"Timed out waiting for {event_name}; request task is still running."
                )
        finally:
            if not event_task.done():
                event_task.cancel()
            await asyncio.gather(event_task, return_exceptions=True)

    class ControlledClock:
        def now(self, request_name: str) -> datetime:
            timestamp = first_time + timedelta(seconds=len(clock_calls))
            clock_calls.append((request_name, timestamp))
            execution_events.append(("clock_sampled", request_name))
            return timestamp

    clock = ControlledClock()

    class SynchronizedUserRepository(SqlAlchemyUserRepository):
        def __init__(
            self,
            session: AsyncSession,
            request_name: str,
        ) -> None:
            super().__init__(session)
            self._request_name = request_name

        async def get_by_email_for_update(self, account_email):
            if self._request_name == "second":
                execution_events.append(("before_lock_query", "second"))
                second_before_lock.set()
                await release_second_lock.wait()
            user = await super().get_by_email_for_update(account_email)
            lock_acquisitions.append(self._request_name)
            execution_events.append(("lock_acquired", self._request_name))
            if self._request_name == "first":
                first_account_lock_acquired.set()
            return user

    class SynchronizedUnitOfWork(SqlAlchemyIdentityUnitOfWork):
        def __init__(
            self,
            session: AsyncSession,
            request_name: str,
        ) -> None:
            super().__init__(session, _account_profiles(session))
            # SqlAlchemyIdentityUnitOfWork.users is a writable attribute, not a
            # read-only property; replace it with a repository that observes locks.
            self.users = SynchronizedUserRepository(session, request_name)
            self._request_name = request_name

        @asynccontextmanager
        async def transaction(self):
            async with super().transaction() as work:
                yield work
            if self._request_name == "first":
                execution_events.append(("transaction_committed", "first"))

    async def request_reset(request_name: str) -> None:
        async with isolated_session_factory() as session:
            session_ids.add(id(session))
            service = IdentityAuthService(
                SynchronizedUnitOfWork(session, request_name),
                TestPasswordHasher(),
                SimpleNamespace(),
                SimpleNamespace(),
                SimpleNamespace(password_reset_token_lifetime=timedelta(minutes=15)),
                SimpleNamespace(now=lambda: clock.now(request_name)),
                email_provider=CapturingEmailProvider(),
            )
            assert (
                service.request_password_reset.__func__
                is IdentityAuthService.request_password_reset
            )
            production_calls.append(request_name)
            await service.request_password_reset(email)

    task_second = asyncio.create_task(request_reset("second"))
    tasks.append(task_second)
    try:
        await wait_for_event_or_task(
            second_before_lock,
            task_second,
            "Request B's pre-lock synchronization event",
        )
        task_first = asyncio.create_task(request_reset("first"))
        tasks.append(task_first)
        await wait_for_event_or_task(
            first_account_lock_acquired,
            task_first,
            "Request A's account-lock acquisition",
        )
        await asyncio.wait_for(task_first, timeout=10)
        release_second_lock.set()
        await asyncio.wait_for(task_second, timeout=10)
    finally:
        release_second_lock.set()
        for task in tasks:
            if not task.done():
                task.cancel()
        await asyncio.gather(*tasks, return_exceptions=True)

    async with isolated_session_factory() as session:
        tokens = (
            await session.scalars(
                select(PasswordResetTokenModel).where(
                    PasswordResetTokenModel.user_id == user_id
                )
            )
        ).all()
        current_time = datetime.now(UTC)
        active_tokens = [
            token
            for token in tokens
            if token.consumed_at is None and token.expires_at > current_time
        ]
        outbox_messages = (
            await session.scalars(
                select(EmailOutboxModel).where(EmailOutboxModel.user_id == user_id)
            )
        ).all()
        cipher = SqlAlchemyEmailOutboxRepository(session)._cipher()

    assert len(tokens) == 2
    assert len(active_tokens) == 1
    tokens_by_created_at = sorted(tokens, key=lambda token: token.created_at)
    assert tokens_by_created_at[0].consumed_at is not None
    assert tokens_by_created_at[1].consumed_at is None
    assert len(session_ids) == 2
    assert production_calls == ["second", "first"]
    assert lock_acquisitions == ["first", "second"]
    assert [name for name, _ in clock_calls] == ["first", "second"]
    assert clock_calls[0][1] < clock_calls[1][1]
    assert execution_events == [
        ("before_lock_query", "second"),
        ("lock_acquired", "first"),
        ("clock_sampled", "first"),
        ("transaction_committed", "first"),
        ("lock_acquired", "second"),
        ("clock_sampled", "second"),
    ]
    assert sum(token.consumed_at is not None for token in tokens) == 1
    assert len(outbox_messages) == 2
    plaintext_messages = [
        cipher.decrypt(message.encrypted_payload.encode("ascii")).decode("utf-8")
        for message in outbox_messages
    ]
    raw_tokens: set[str] = set()
    for plaintext in plaintext_messages:
        body = json.loads(plaintext)["body"]
        reset_url = next(
            line.strip()
            for line in body.splitlines()
            if "/reset-password?token=" in line
        )
        raw_token = parse_qs(urlparse(reset_url).query)["token"][0]
        raw_tokens.add(raw_token)
    assert len(raw_tokens) == 2
    assert {token.token_hash for token in tokens} == {
        hashlib.sha256(raw_token.encode("utf-8")).hexdigest()
        for raw_token in raw_tokens
    }
    for message in outbox_messages:
        plaintext = cipher.decrypt(message.encrypted_payload.encode("ascii")).decode(
            "utf-8"
        )
        assert email in plaintext
        assert plaintext not in message.encrypted_payload
        assert all(
            raw_token not in message.encrypted_payload for raw_token in raw_tokens
        )


async def _seed_user_with_profile(
    session_factory: async_sessionmaker[AsyncSession],
    *,
    email: str,
    username: str,
) -> UUID:
    user_id = uuid4()
    # In the past, so that every real change moves updated_at forward.
    seeded_at = datetime.now(UTC) - timedelta(minutes=1)
    async with session_factory() as session:
        async with session.begin():
            session.add(
                UserModel(
                    id=user_id,
                    email=email,
                    password_hash="not-used-by-profile-updates",
                    is_active=True,
                    is_verified=True,
                    created_at=seeded_at,
                    updated_at=seeded_at,
                )
            )
            # The profile row references the user row.
            await session.flush()
            session.add(
                UserProfileModel(
                    id=uuid4(),
                    user_id=user_id,
                    username=username,
                    display_name="Player One",
                    avatar_media_id=None,
                    bio=None,
                    created_at=seeded_at,
                    updated_at=seeded_at,
                )
            )
    return user_id


async def _stored_profile(
    session_factory: async_sessionmaker[AsyncSession],
    user_id: UUID,
) -> UserProfileModel:
    async with session_factory() as session:
        model = await session.scalar(
            select(UserProfileModel).where(UserProfileModel.user_id == user_id)
        )
    assert model is not None
    return model


@pytest.mark.anyio
async def test_profile_update_commits_on_a_session_authentication_already_used(
    isolated_session_factory: async_sessionmaker[AsyncSession],
) -> None:
    from src.shared.domain import UserId

    user_id = await _seed_user_with_profile(
        isolated_session_factory,
        email="profile-update@example.test",
        username="player_one",
    )

    async with isolated_session_factory() as session:
        # Stand-in for get_current_user, which reads through the same
        # request-scoped session and so autobegins a transaction before the
        # profile service runs.
        await session.scalar(select(UserModel.id).where(UserModel.id == user_id))
        assert session.in_transaction()

        updated = await UserProfileService(
            SqlAlchemyUserProfilesUnitOfWork(session)
        ).update_profile(
            UserId(user_id),
            ProfileChanges(display_name="Speedy", bio="Sub-15 average"),
        )

        assert not session.in_transaction()

    stored = await _stored_profile(isolated_session_factory, user_id)
    assert (stored.username, stored.display_name, stored.bio) == (
        "player_one",
        "Speedy",
        "Sub-15 average",
    )
    assert stored.updated_at == updated.updated_at
    assert stored.updated_at > stored.created_at


@pytest.mark.anyio
async def test_profile_username_conflict_rolls_back_and_session_stays_usable(
    isolated_session_factory: async_sessionmaker[AsyncSession],
) -> None:
    from src.shared.domain import UserId

    user_id = await _seed_user_with_profile(
        isolated_session_factory,
        email="profile-conflict@example.test",
        username="player_one",
    )
    await _seed_user_with_profile(
        isolated_session_factory,
        email="profile-owner@example.test",
        username="taken_name",
    )

    async with isolated_session_factory() as session:
        service = UserProfileService(SqlAlchemyUserProfilesUnitOfWork(session))

        with pytest.raises(UsernameAlreadyExistsError):
            await service.update_profile(
                UserId(user_id),
                ProfileChanges(username=" Taken_Name ", bio="Never stored"),
            )

        # The failed flush rolled the transaction back; the same session must
        # still serve a later update and start it from the stored state.
        updated = await service.update_profile(
            UserId(user_id),
            ProfileChanges(display_name="After Conflict"),
        )

    assert updated.username.value == "player_one"
    assert updated.bio is None
    stored = await _stored_profile(isolated_session_factory, user_id)
    assert (stored.username, stored.display_name, stored.bio) == (
        "player_one",
        "After Conflict",
        None,
    )


@pytest.mark.anyio
async def test_concurrent_profile_updates_serialize_on_the_profile_row_lock(
    isolated_session_factory: async_sessionmaker[AsyncSession],
) -> None:
    from src.shared.domain import UserId

    user_id = await _seed_user_with_profile(
        isolated_session_factory,
        email="profile-concurrency@example.test",
        username="player_one",
    )
    lock_acquired = asyncio.Event()
    release_lock = asyncio.Event()

    async def rename_while_holding_the_row_lock() -> None:
        async with isolated_session_factory() as session:
            async with session.begin():
                model = await session.scalar(
                    select(UserProfileModel)
                    .where(UserProfileModel.user_id == user_id)
                    .with_for_update()
                )
                assert model is not None
                model.display_name = "Renamed While Locked"
                await session.flush()
                lock_acquired.set()
                await release_lock.wait()

    async def update_bio() -> UserProfile:
        async with isolated_session_factory() as session:
            return await UserProfileService(
                SqlAlchemyUserProfilesUnitOfWork(session)
            ).update_profile(UserId(user_id), ProfileChanges(bio="Set concurrently"))

    async def wait_for_blocked_profile_update() -> None:
        deadline = asyncio.get_running_loop().time() + 10
        while asyncio.get_running_loop().time() < deadline:
            async with isolated_session_factory() as monitor:
                waiting_updates = await monitor.scalar(
                    text(
                        """
                        SELECT count(*)
                        FROM pg_stat_activity AS activity
                        WHERE activity.datname = current_database()
                          AND activity.wait_event_type = 'Lock'
                          AND cardinality(pg_blocking_pids(activity.pid)) > 0
                          AND activity.query ILIKE '%user_profile_profiles%'
                        """
                    )
                )
            if waiting_updates == 1:
                return
            await asyncio.sleep(0.01)
        raise AssertionError(
            "Expected the profile update to block on the profile row lock."
        )

    lock_holder = asyncio.create_task(rename_while_holding_the_row_lock())
    profile_update: asyncio.Task[UserProfile] | None = None
    try:
        await asyncio.wait_for(lock_acquired.wait(), timeout=10)
        profile_update = asyncio.create_task(update_bio())
        await wait_for_blocked_profile_update()
    except BaseException:
        if profile_update is not None:
            profile_update.cancel()
            await asyncio.gather(profile_update, return_exceptions=True)
        raise
    finally:
        release_lock.set()
        await lock_holder

    updated = await asyncio.wait_for(profile_update, timeout=10)

    # The update read the profile only after the lock holder committed, so it
    # started from the renamed state rather than from a stale copy.
    assert updated.display_name == "Renamed While Locked"
    assert updated.bio == "Set concurrently"
    stored = await _stored_profile(isolated_session_factory, user_id)
    assert (stored.display_name, stored.bio) == (
        "Renamed While Locked",
        "Set concurrently",
    )


@pytest.mark.anyio
async def test_current_user_profile_endpoints_end_to_end(
    isolated_engine: AsyncEngine,
    isolated_session_factory: async_sessionmaker[AsyncSession],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    import httpx

    from src.core.rate_limiting import limiter
    from src.main import api_app

    # The application's request sessions now come from the test database,
    # configured like the production SessionFactory.
    monkeypatch.setattr(
        session_module,
        "SessionFactory",
        async_sessionmaker(
            isolated_engine,
            class_=AsyncSession,
            autoflush=False,
            expire_on_commit=False,
        ),
    )
    password = "a sufficiently long passphrase"
    hasher = Argon2IdPasswordHasher()
    user_id = await _seed_user_with_profile(
        isolated_session_factory,
        email="profile-api@example.test",
        username="player_one",
    )
    other_user_id = await _seed_user_with_profile(
        isolated_session_factory,
        email="profile-api-other@example.test",
        username="taken_name",
    )
    async with isolated_session_factory() as session:
        async with session.begin():
            user = await session.get(UserModel, user_id)
            assert user is not None
            user.password_hash = hasher.hash(password).value
            # Login refuses accounts without a role.
            role = RoleModel(name=Role.USER.value)
            session.add(role)
            await session.flush()
            session.add(UserRoleModel(user_id=user_id, role_id=role.id))

    def create_auth_service(session: AsyncSession) -> IdentityAuthService:
        return IdentityAuthService(
            build_identity_unit_of_work(session),
            hasher,
            build_access_token_service(),
            SecureRefreshTokenService(),
            IdentityRuntimeConfig(
                access_token_lifetime=timedelta(minutes=15),
                refresh_token_lifetime=timedelta(days=30),
            ),
            SimpleNamespace(now=lambda: datetime.now(UTC)),
        )

    async with isolated_session_factory() as session:
        login = await create_auth_service(session).login(
            "player_one", password, client_ip="127.0.0.1"
        )
    headers = {"Authorization": f"Bearer {login.access_token}"}

    limiter.reset()
    try:
        async with httpx.AsyncClient(
            transport=httpx.ASGITransport(app=api_app),
            base_url="http://testserver",
        ) as client:
            anonymous = await client.get("/api/v1/users/me")
            fetched = await client.get("/api/v1/users/me", headers=headers)
            patched = await client.patch(
                "/api/v1/users/me",
                headers=headers,
                json={"display_name": "Speedy", "bio": "Sub-15 average"},
            )
            conflict = await client.patch(
                "/api/v1/users/me",
                headers=headers,
                json={"username": "Taken_Name", "bio": "Never stored"},
            )
            renamed = await client.patch(
                "/api/v1/users/me",
                headers=headers,
                json={"username": " New_Name "},
            )
            refetched = await client.get("/api/v1/users/me", headers=headers)
    finally:
        limiter.reset()

    assert anonymous.status_code == 401
    assert fetched.status_code == 200
    assert fetched.json()["id"] == str(user_id)
    assert fetched.json()["username"] == "player_one"
    assert fetched.json()["bio"] is None
    assert patched.status_code == 200
    assert conflict.status_code == 409
    assert renamed.status_code == 200
    assert refetched.json() == renamed.json()
    assert refetched.json()["username"] == "new_name"
    assert refetched.json()["display_name"] == "Speedy"
    assert refetched.json()["bio"] == "Sub-15 average"

    stored = await _stored_profile(isolated_session_factory, user_id)
    assert (stored.username, stored.display_name, stored.bio) == (
        "new_name",
        "Speedy",
        "Sub-15 average",
    )
    other = await _stored_profile(isolated_session_factory, other_user_id)
    assert (other.username, other.display_name, other.bio) == (
        "taken_name",
        "Player One",
        None,
    )

    # Identity resolves usernames through User Profiles, so the new name is
    # the login identifier from now on and the old one no longer is.
    async with isolated_session_factory() as session:
        relogin = await create_auth_service(session).login(
            "new_name", password, client_ip="127.0.0.1"
        )
        assert relogin.access_token
        with pytest.raises(InvalidCredentialsError):
            await create_auth_service(session).login(
                "player_one", password, client_ip="127.0.0.1"
            )
