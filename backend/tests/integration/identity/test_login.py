import asyncio
import hashlib
from datetime import UTC, datetime, timedelta
from types import SimpleNamespace
from uuid import uuid4

import pytest
from sqlalchemy import select, text
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from src.composition.identity import build_identity_unit_of_work
from src.modules.identity.application.auth_service import (
    AuthenticationResult,
    AuthService,
)
from src.modules.identity.application.password_reset_service import PasswordResetService
from src.modules.identity.domain.exceptions import (
    AccountThrottleUnavailableError,
    InvalidCredentialsError,
)
from src.modules.identity.domain.value_objects.password_hash import PasswordHash
from src.modules.identity.domain.value_objects.role import Role
from src.modules.identity.infrastructure.config import IdentityRuntimeConfig
from src.modules.identity.infrastructure.models import (
    RefreshSessionModel,
    RoleModel,
    UserModel,
    UserRoleModel,
)
from src.modules.identity.infrastructure.password_hasher import Argon2IdPasswordHasher
from src.modules.identity.infrastructure.refresh_token import SecureRefreshTokenService
from src.modules.identity.infrastructure.token_service import JwtAccessTokenService
from src.modules.identity.infrastructure.unit_of_work import (
    SqlAlchemyIdentityUnitOfWork,
)
from src.modules.user_profiles.infrastructure.models import UserProfileModel
from tests.integration.identity.support import account_profiles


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
        service = AuthService(
            unit_of_work=build_identity_unit_of_work(session),
            password_hasher=current_hasher,
            token_service=JwtAccessTokenService(
                secret="test-secret-that-is-not-used-outside-this-test",
                issuer="cubiland-test",
                audience="cubiland-test",
                lifetime=timedelta(minutes=15),
            ),
            refresh_token_service=SecureRefreshTokenService(),
            config=IdentityRuntimeConfig(
                access_token_lifetime=timedelta(minutes=15),
                refresh_token_lifetime=timedelta(days=30),
            ),
            clock=SimpleNamespace(now=lambda: datetime.now(UTC)),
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
            super().__init__(session, account_profiles(session))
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

    clock = SimpleNamespace(now=lambda: datetime.now(UTC))

    async def login() -> AuthenticationResult:
        async with isolated_session_factory() as session:
            service = AuthService(
                GatedUnitOfWork(session),
                hasher,
                access_tokens,
                refresh_tokens,
                identity_config,
                clock,
            )
            return await service.login(
                "username_rehash_race",
                login_password,
                client_ip="127.0.0.1",
            )

    async def reset() -> bool:
        async with isolated_session_factory() as session:
            service = PasswordResetService(
                build_identity_unit_of_work(session), hasher, identity_config, clock
            )
            return await service.reset(raw_reset_token, "new reset password phrase")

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
        service = AuthService(
            unit_of_work=build_identity_unit_of_work(session),
            password_hasher=hasher,
            token_service=JwtAccessTokenService(
                secret="test-secret-that-is-not-used-outside-this-test",
                issuer="cubiland-test",
                audience="cubiland-test",
                lifetime=timedelta(minutes=15),
            ),
            refresh_token_service=SecureRefreshTokenService(),
            config=IdentityRuntimeConfig(
                access_token_lifetime=timedelta(minutes=15),
                refresh_token_lifetime=timedelta(days=30),
            ),
            clock=SimpleNamespace(now=lambda: datetime.now(UTC)),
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
        service = AuthService(
            unit_of_work=build_identity_unit_of_work(session),
            password_hasher=hasher,
            token_service=JwtAccessTokenService(
                secret="test-secret-that-is-not-used-outside-this-test",
                issuer="cubiland-test",
                audience="cubiland-test",
                lifetime=timedelta(minutes=15),
            ),
            refresh_token_service=SecureRefreshTokenService(),
            config=IdentityRuntimeConfig(
                access_token_lifetime=timedelta(minutes=15),
                refresh_token_lifetime=timedelta(days=30),
            ),
            clock=SimpleNamespace(now=lambda: datetime.now(UTC)),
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
