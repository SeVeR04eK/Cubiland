import asyncio
from types import SimpleNamespace

import pytest
from sqlalchemy.exc import IntegrityError

from src.modules.identity.application.account_profiles import (
    AccountProfile,
    AccountProfiles,
)
from src.modules.identity.application.exceptions import (
    InvalidAccountProfileError,
    UsernameUnavailableError,
)
from src.modules.identity.domain.value_objects.user_id import UserId
from src.modules.user_profiles.application.account_profiles import (
    UserProfilesAccountProfiles,
)
from src.modules.user_profiles.domain import (
    Username,
    UsernameAlreadyExistsError,
    UserProfile,
)
from src.modules.user_profiles.infrastructure.models import UserProfileModel
from src.modules.user_profiles.infrastructure.repositories import (
    SqlAlchemyUserProfileRepository,
)

OWNER = UserId.new()


class InMemoryProfiles:
    def __init__(self, *profiles: UserProfile) -> None:
        self.by_username = {profile.username: profile for profile in profiles}
        self.added: list[UserProfile] = []
        self.add_error: Exception | None = None

    async def get_by_id(self, _profile_id):
        return None

    async def get_by_user_id(self, _user_id):
        return None

    async def get_by_username(self, username: Username) -> UserProfile | None:
        return self.by_username.get(username)

    async def add(self, profile: UserProfile) -> None:
        if self.add_error is not None:
            raise self.add_error
        self.added.append(profile)
        self.by_username[profile.username] = profile

    async def update(self, _profile: UserProfile) -> None:
        return None


def _adapter(*profiles: UserProfile) -> tuple[UserProfilesAccountProfiles, object]:
    repository = InMemoryProfiles(*profiles)
    return UserProfilesAccountProfiles(repository), repository


def test_adapter_satisfies_identity_port() -> None:
    adapter: AccountProfiles = UserProfilesAccountProfiles(InMemoryProfiles())

    assert adapter.normalize_username(" Player_One ") == "player_one"


@pytest.mark.parametrize("username", ["ab", "has space", "ünicode", "x" * 31])
def test_invalid_usernames_surface_as_identity_errors(username: str) -> None:
    adapter, _ = _adapter()

    with pytest.raises(InvalidAccountProfileError):
        adapter.normalize_username(username)
    with pytest.raises(InvalidAccountProfileError):
        asyncio.run(adapter.find_user_id_by_username(username))


def test_username_lookups_resolve_profile_owner() -> None:
    existing = UserProfile.create(OWNER, Username("player_one"), "Player One")
    adapter, _ = _adapter(existing)

    assert asyncio.run(adapter.is_username_taken("player_one")) is True
    assert asyncio.run(adapter.is_username_taken("someone_else")) is False
    assert asyncio.run(adapter.find_user_id_by_username("PLAYER_ONE")) == OWNER
    assert asyncio.run(adapter.find_user_id_by_username("someone_else")) is None


def test_create_profile_defaults_display_name_to_username() -> None:
    adapter, repository = _adapter()

    created = asyncio.run(adapter.create_profile(OWNER, "Player_One", None))

    assert created == AccountProfile(username="player_one", display_name="player_one")
    [stored] = repository.added
    assert stored.user_id == OWNER
    assert stored.username == Username("player_one")


def test_create_profile_keeps_explicit_display_name() -> None:
    adapter, _ = _adapter()

    created = asyncio.run(adapter.create_profile(OWNER, "player_one", "Player One"))

    assert created == AccountProfile(username="player_one", display_name="Player One")


@pytest.mark.parametrize("display_name", ["x" * 129, "invalid\x00name"])
def test_invalid_display_name_is_rejected_before_persistence(
    display_name: str,
) -> None:
    adapter, repository = _adapter()

    with pytest.raises(InvalidAccountProfileError):
        asyncio.run(adapter.create_profile(OWNER, "player_one", display_name))

    assert repository.added == []


def test_username_conflict_on_write_maps_to_identity_error() -> None:
    adapter, repository = _adapter()
    repository.add_error = UsernameAlreadyExistsError()

    with pytest.raises(UsernameUnavailableError):
        asyncio.run(adapter.create_profile(OWNER, "player_one", None))


class _DbError:
    def __init__(self, constraint_name: str) -> None:
        self.driver_exception = SimpleNamespace(constraint_name=constraint_name)


class _FlushFailingSession:
    def __init__(self, constraint_name: str) -> None:
        self.added: list[object] = []
        self.constraint_name = constraint_name

    def add(self, instance: object) -> None:
        self.added.append(instance)

    async def flush(self) -> None:
        raise IntegrityError("insert", {}, _DbError(self.constraint_name))


def test_repository_maps_username_constraint_at_the_insert() -> None:
    session = _FlushFailingSession("uq_user_profile_profiles_username")
    repository = SqlAlchemyUserProfileRepository(session)
    profile = UserProfile.create(OWNER, Username("player_one"), "Player One")

    with pytest.raises(UsernameAlreadyExistsError):
        asyncio.run(repository.add(profile))

    assert [type(item) for item in session.added] == [UserProfileModel]


def test_repository_reraises_other_integrity_errors() -> None:
    session = _FlushFailingSession("fk_user_profile_profiles_user_id")
    repository = SqlAlchemyUserProfileRepository(session)
    profile = UserProfile.create(OWNER, Username("player_one"), "Player One")

    with pytest.raises(IntegrityError):
        asyncio.run(repository.add(profile))


def test_profile_table_keeps_username_uniqueness_at_database_boundary() -> None:
    profile_uniques = {
        constraint.name
        for constraint in UserProfileModel.__table__.constraints
        if constraint.__class__.__name__ == "UniqueConstraint"
    }

    assert "uq_user_profile_profiles_username" in profile_uniques
