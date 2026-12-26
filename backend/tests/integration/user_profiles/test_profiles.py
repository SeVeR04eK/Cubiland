import asyncio
from datetime import UTC, datetime, timedelta
from types import SimpleNamespace
from uuid import UUID, uuid4

import pytest
from sqlalchemy import select, text
from sqlalchemy.ext.asyncio import AsyncEngine, AsyncSession, async_sessionmaker

from src.composition.identity import build_identity_unit_of_work
from src.infrastructure.database import session as session_module
from src.modules.identity.application.auth_service import AuthService
from src.modules.identity.domain.exceptions import InvalidCredentialsError
from src.modules.identity.domain.value_objects.role import Role
from src.modules.identity.infrastructure.config import (
    IdentityRuntimeConfig,
    build_access_token_service,
)
from src.modules.identity.infrastructure.models import (
    RoleModel,
    UserModel,
    UserRoleModel,
)
from src.modules.identity.infrastructure.password_hasher import Argon2IdPasswordHasher
from src.modules.identity.infrastructure.refresh_token import SecureRefreshTokenService
from src.modules.user_profiles.application.profile_service import (
    ProfileChanges,
    UserProfileService,
)
from src.modules.user_profiles.domain import UsernameAlreadyExistsError, UserProfile
from src.modules.user_profiles.infrastructure.models import UserProfileModel
from src.modules.user_profiles.infrastructure.unit_of_work import (
    SqlAlchemyUserProfilesUnitOfWork,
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
async def test_profile_update_commits_its_own_transaction(
    isolated_session_factory: async_sessionmaker[AsyncSession],
) -> None:
    from src.shared.domain import UserId

    user_id = await _seed_user_with_profile(
        isolated_session_factory,
        email="profile-update@example.test",
        username="player_one",
    )

    async with isolated_session_factory() as session:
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

    def create_auth_service(session: AsyncSession) -> AuthService:
        return AuthService(
            unit_of_work=build_identity_unit_of_work(session),
            password_hasher=hasher,
            token_service=build_access_token_service(),
            refresh_token_service=SecureRefreshTokenService(),
            config=IdentityRuntimeConfig(
                access_token_lifetime=timedelta(minutes=15),
                refresh_token_lifetime=timedelta(days=30),
            ),
            clock=SimpleNamespace(now=lambda: datetime.now(UTC)),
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
