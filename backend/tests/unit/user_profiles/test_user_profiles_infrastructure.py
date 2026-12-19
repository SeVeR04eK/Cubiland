import asyncio
from datetime import UTC, datetime, timedelta
from types import SimpleNamespace

import pytest
from sqlalchemy.dialects import postgresql
from sqlalchemy.exc import IntegrityError

from src.modules.identity.domain.value_objects.user_id import UserId
from src.modules.user_profiles.domain import (
    Username,
    UsernameAlreadyExistsError,
    UserProfile,
)
from src.modules.user_profiles.infrastructure.models import UserProfileModel
from src.modules.user_profiles.infrastructure.repositories import (
    SqlAlchemyUserProfileRepository,
)
from src.modules.user_profiles.infrastructure.unit_of_work import (
    SqlAlchemyUserProfilesUnitOfWork,
)

OWNER = UserId.new()
CREATED_AT = datetime(2026, 1, 1, tzinfo=UTC)


class _DbError:
    def __init__(self, constraint_name: str) -> None:
        self.driver_exception = SimpleNamespace(constraint_name=constraint_name)


def _profile() -> UserProfile:
    return UserProfile.create(
        OWNER,
        Username("player_one"),
        "Player One",
        created_at=CREATED_AT,
    )


def _model_of(profile: UserProfile) -> UserProfileModel:
    return UserProfileModel(
        id=profile.id.value,
        user_id=profile.user_id.value,
        username=profile.username.value,
        display_name=profile.display_name,
        avatar_media_id=profile.avatar_media_id,
        bio=profile.bio,
        created_at=profile.created_at,
        updated_at=profile.updated_at,
    )


class _ProfileRowSession:
    """Holds one profile row; flush optionally loses a constraint race."""

    def __init__(self, model: UserProfileModel | None) -> None:
        self.model = model
        self.flush_error_constraint: str | None = None
        self.flushes = 0
        self.statements: list[object] = []

    async def get(self, _model_class, _key):
        return self.model

    async def scalar(self, statement):
        self.statements.append(statement)
        return self.model

    async def flush(self) -> None:
        self.flushes += 1
        if self.flush_error_constraint is not None:
            raise IntegrityError(
                "update",
                {},
                _DbError(self.flush_error_constraint),
            )


def test_locked_lookup_selects_for_update_and_refreshes_the_identity_map() -> None:
    profile = _profile()
    session = _ProfileRowSession(_model_of(profile))
    repository = SqlAlchemyUserProfileRepository(session)

    loaded = asyncio.run(repository.get_by_user_id_for_update(OWNER))

    assert loaded == profile
    [statement] = session.statements
    assert "FOR UPDATE" in str(statement.compile(dialect=postgresql.dialect()))
    assert statement.get_execution_options()["populate_existing"] is True


def test_update_writes_profile_state_and_flushes() -> None:
    profile = _profile()
    model = _model_of(profile)
    session = _ProfileRowSession(model)
    updated_at = CREATED_AT + timedelta(minutes=5)
    profile.update_profile(
        Username("new_name"),
        "New Name",
        avatar_media_id=None,
        bio="Bio",
        at=updated_at,
    )

    asyncio.run(SqlAlchemyUserProfileRepository(session).update(profile))

    assert (model.username, model.display_name, model.bio, model.updated_at) == (
        "new_name",
        "New Name",
        "Bio",
        updated_at,
    )
    assert session.flushes == 1


def test_update_maps_the_username_constraint_at_the_flush() -> None:
    profile = _profile()
    session = _ProfileRowSession(_model_of(profile))
    session.flush_error_constraint = "uq_user_profile_profiles_username"

    with pytest.raises(UsernameAlreadyExistsError):
        asyncio.run(SqlAlchemyUserProfileRepository(session).update(profile))


def test_update_reraises_other_integrity_errors() -> None:
    profile = _profile()
    session = _ProfileRowSession(_model_of(profile))
    session.flush_error_constraint = "uq_user_profile_profiles_user_id"

    with pytest.raises(IntegrityError):
        asyncio.run(SqlAlchemyUserProfileRepository(session).update(profile))


class _TransactionSession:
    def __init__(self, commit_error: Exception | None = None) -> None:
        self.calls: list[str] = []
        self.commit_error = commit_error

    def begin(self):
        raise AssertionError(
            "begin() fails on a session that already autobegan a transaction."
        )

    async def commit(self) -> None:
        self.calls.append("commit")
        if self.commit_error is not None:
            raise self.commit_error

    async def rollback(self) -> None:
        self.calls.append("rollback")


def test_unit_of_work_commits_the_open_transaction_on_success() -> None:
    session = _TransactionSession()
    unit_of_work = SqlAlchemyUserProfilesUnitOfWork(session)

    async def run() -> None:
        async with unit_of_work.transaction() as work:
            assert work is unit_of_work
            assert work.profiles._session is session

    asyncio.run(run())

    assert session.calls == ["commit"]


def test_unit_of_work_rolls_back_and_reraises_on_failure() -> None:
    session = _TransactionSession()
    unit_of_work = SqlAlchemyUserProfilesUnitOfWork(session)

    async def run() -> None:
        async with unit_of_work.transaction():
            raise UsernameAlreadyExistsError()

    with pytest.raises(UsernameAlreadyExistsError):
        asyncio.run(run())

    assert session.calls == ["rollback"]


def test_unit_of_work_rolls_back_and_reraises_when_commit_fails() -> None:
    session = _TransactionSession(commit_error=ConnectionError("connection lost"))
    unit_of_work = SqlAlchemyUserProfilesUnitOfWork(session)

    async def run() -> None:
        async with unit_of_work.transaction():
            pass

    with pytest.raises(ConnectionError, match="connection lost"):
        asyncio.run(run())

    assert session.calls == ["commit", "rollback"]


def test_unit_of_work_rolls_back_when_the_block_is_cancelled() -> None:
    session = _TransactionSession()
    unit_of_work = SqlAlchemyUserProfilesUnitOfWork(session)

    async def run() -> None:
        entered = asyncio.Event()

        async def update() -> None:
            async with unit_of_work.transaction():
                entered.set()
                await asyncio.Event().wait()

        task = asyncio.create_task(update())
        await entered.wait()
        task.cancel()
        with pytest.raises(asyncio.CancelledError):
            await task

    asyncio.run(run())

    assert session.calls == ["rollback"]
