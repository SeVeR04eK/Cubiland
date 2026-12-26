import asyncio
import hashlib
from datetime import UTC, datetime, timedelta
from types import SimpleNamespace
from unittest.mock import Mock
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
from src.modules.identity.domain.exceptions import InvalidRefreshSessionError
from src.modules.identity.domain.value_objects.password_hash import PasswordHash
from src.modules.identity.domain.value_objects.role import Role
from src.modules.identity.infrastructure.config import IdentityRuntimeConfig
from src.modules.identity.infrastructure.models import (
    RefreshSessionModel,
    RoleModel,
    UserModel,
    UserRoleModel,
)
from src.modules.identity.infrastructure.refresh_token import SecureRefreshTokenService
from src.modules.identity.infrastructure.token_service import JwtAccessTokenService
from src.modules.identity.infrastructure.unit_of_work import (
    SqlAlchemyIdentityUnitOfWork,
)
from tests.integration.identity.support import account_profiles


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
            service = AuthService(
                unit_of_work=build_identity_unit_of_work(session),
                password_hasher=Mock(),
                token_service=access_tokens,
                refresh_token_service=refresh_tokens,
                config=identity_config,
                clock=SimpleNamespace(now=lambda: datetime.now(UTC)),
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
            super().__init__(session, account_profiles(session))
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

    clock = SimpleNamespace(now=lambda: datetime.now(UTC))
    config = SimpleNamespace(
        access_token_lifetime=timedelta(minutes=15),
        refresh_token_lifetime=timedelta(days=30),
        password_reset_token_lifetime=timedelta(minutes=15),
    )

    async def reset_password() -> bool:
        async with isolated_session_factory() as session:
            service = PasswordResetService(
                GatedUnitOfWork(session, reset_flow=True),
                TestPasswordHasher(),
                config,
                clock,
            )
            return await service.reset(raw_reset_token, "new reset password phrase")

    async def refresh_session():
        async with isolated_session_factory() as session:
            service = AuthService(
                GatedUnitOfWork(session, reset_flow=False),
                TestPasswordHasher(),
                JwtAccessTokenService(
                    secret="test-secret-that-is-not-used-outside-this-test",
                    issuer="cubiland-test",
                    audience="cubiland-test",
                    lifetime=timedelta(minutes=15),
                ),
                refresh_tokens,
                config,
                clock,
            )
            return await service.refresh(raw_refresh_token)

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
