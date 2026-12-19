import asyncio
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from datetime import UTC, datetime

import pytest

from src.modules.identity.domain.value_objects.user_id import UserId
from src.modules.user_profiles.application.exceptions import UserProfileNotFoundError
from src.modules.user_profiles.application.profile_service import (
    UNSET,
    ProfileChanges,
    UserProfileService,
)
from src.modules.user_profiles.domain import (
    InvalidUsernameError,
    InvalidUserProfileError,
    Username,
    UsernameAlreadyExistsError,
    UserProfile,
)

OWNER = UserId.new()
OTHER_USER = UserId.new()
# Far enough in the past that "now" is always later, so a real change always
# moves updated_at forward.
CREATED_AT = datetime(2026, 1, 1, tzinfo=UTC)


class RecordingProfiles:
    def __init__(self, *profiles: UserProfile) -> None:
        self.by_user_id = {profile.user_id: profile for profile in profiles}
        self.locked_reads: list[UserId] = []
        self.updated: list[UserProfile] = []
        self.update_error: Exception | None = None

    async def get_by_id(self, _profile_id):
        return None

    async def get_by_user_id(self, user_id: UserId) -> UserProfile | None:
        return self.by_user_id.get(user_id)

    async def get_by_user_id_for_update(self, user_id: UserId) -> UserProfile | None:
        self.locked_reads.append(user_id)
        return self.by_user_id.get(user_id)

    async def get_by_username(self, _username):
        return None

    async def add(self, _profile: UserProfile) -> None:
        raise AssertionError("Profile use cases never create profiles.")

    async def update(self, profile: UserProfile) -> None:
        if self.update_error is not None:
            raise self.update_error
        self.updated.append(profile)


class RecordingUnitOfWork:
    def __init__(self, profiles: RecordingProfiles) -> None:
        self.profiles = profiles
        self.opened = 0
        self.committed = 0
        self.rolled_back = 0

    @asynccontextmanager
    async def transaction(self) -> AsyncIterator[RecordingUnitOfWork]:
        self.opened += 1
        try:
            yield self
        except Exception:
            self.rolled_back += 1
            raise
        self.committed += 1


def _profile(
    user_id: UserId = OWNER,
    username: str = "player_one",
    *,
    bio: str | None = "Sub-20 CFOP solver",
) -> UserProfile:
    return UserProfile.create(
        user_id,
        Username(username),
        "Player One",
        bio=bio,
        created_at=CREATED_AT,
    )


def _service(
    *profiles: UserProfile,
) -> tuple[UserProfileService, RecordingUnitOfWork]:
    unit_of_work = RecordingUnitOfWork(RecordingProfiles(*profiles))
    return UserProfileService(unit_of_work), unit_of_work


def test_profile_changes_leave_every_field_unset_by_default() -> None:
    changes = ProfileChanges()

    assert changes.username is UNSET
    assert changes.display_name is UNSET
    assert changes.bio is UNSET


def test_get_profile_returns_only_the_callers_profile() -> None:
    own = _profile()
    other = _profile(OTHER_USER, "someone_else")
    service, unit_of_work = _service(own, other)

    assert asyncio.run(service.get_profile(OWNER)) is own
    assert asyncio.run(service.get_profile(OTHER_USER)) is other
    # A read needs no transaction and takes no lock.
    assert unit_of_work.opened == 0
    assert unit_of_work.profiles.locked_reads == []


def test_get_profile_raises_when_the_account_has_no_profile() -> None:
    service, _ = _service(_profile(OTHER_USER, "someone_else"))

    with pytest.raises(UserProfileNotFoundError):
        asyncio.run(service.get_profile(OWNER))


def test_partial_update_changes_only_the_supplied_fields() -> None:
    profile = _profile()
    service, unit_of_work = _service(profile)

    updated = asyncio.run(
        service.update_profile(OWNER, ProfileChanges(display_name="Speedy"))
    )

    assert updated is profile
    assert updated.display_name == "Speedy"
    assert updated.username == Username("player_one")
    assert updated.bio == "Sub-20 CFOP solver"
    assert updated.avatar_media_id is None
    assert updated.created_at == CREATED_AT
    assert updated.updated_at > CREATED_AT
    assert unit_of_work.profiles.locked_reads == [OWNER]
    assert unit_of_work.profiles.updated == [profile]
    assert (unit_of_work.committed, unit_of_work.rolled_back) == (1, 0)


def test_update_only_touches_the_callers_profile() -> None:
    own = _profile()
    other = _profile(OTHER_USER, "someone_else")
    service, unit_of_work = _service(own, other)

    asyncio.run(service.update_profile(OWNER, ProfileChanges(bio="Updated")))

    assert own.bio == "Updated"
    assert other.bio == "Sub-20 CFOP solver"
    assert other.updated_at == CREATED_AT
    assert unit_of_work.profiles.locked_reads == [OWNER]


def test_update_sets_and_clears_the_bio() -> None:
    profile = _profile(bio=None)
    service, _ = _service(profile)

    asyncio.run(service.update_profile(OWNER, ProfileChanges(bio="Learning F2L")))
    assert profile.bio == "Learning F2L"

    asyncio.run(service.update_profile(OWNER, ProfileChanges(bio=None)))
    assert profile.bio is None
    assert profile.display_name == "Player One"


def test_update_normalizes_the_new_username() -> None:
    profile = _profile()
    service, _ = _service(profile)

    asyncio.run(service.update_profile(OWNER, ProfileChanges(username=" New_Name ")))

    assert profile.username == Username("new_name")
    assert profile.username.value == "new_name"


def test_update_without_changes_keeps_updated_at() -> None:
    profile = _profile()
    service, unit_of_work = _service(profile)

    asyncio.run(service.update_profile(OWNER, ProfileChanges()))
    # Re-sending current values is not a change either.
    asyncio.run(
        service.update_profile(
            OWNER,
            ProfileChanges(username="PLAYER_ONE", display_name="Player One"),
        )
    )

    assert profile.updated_at == CREATED_AT
    assert unit_of_work.committed == 2


def test_invalid_username_is_rejected_before_a_transaction_opens() -> None:
    service, unit_of_work = _service(_profile())

    with pytest.raises(InvalidUsernameError):
        asyncio.run(service.update_profile(OWNER, ProfileChanges(username="no way!")))

    assert unit_of_work.opened == 0
    assert unit_of_work.profiles.updated == []


@pytest.mark.parametrize(
    "changes",
    [
        ProfileChanges(display_name="x" * 129),
        ProfileChanges(display_name="nul\x00name"),
        ProfileChanges(bio="x" * 501),
    ],
)
def test_invalid_profile_values_roll_back_without_writing(
    changes: ProfileChanges,
) -> None:
    profile = _profile()
    service, unit_of_work = _service(profile)

    with pytest.raises(InvalidUserProfileError):
        asyncio.run(service.update_profile(OWNER, changes))

    assert profile.display_name == "Player One"
    assert profile.bio == "Sub-20 CFOP solver"
    assert unit_of_work.profiles.updated == []
    assert (unit_of_work.committed, unit_of_work.rolled_back) == (0, 1)


def test_username_conflict_on_write_propagates_and_rolls_back() -> None:
    service, unit_of_work = _service(_profile())
    unit_of_work.profiles.update_error = UsernameAlreadyExistsError()

    with pytest.raises(UsernameAlreadyExistsError):
        asyncio.run(
            service.update_profile(OWNER, ProfileChanges(username="taken_name"))
        )

    assert (unit_of_work.committed, unit_of_work.rolled_back) == (0, 1)


def test_update_raises_when_the_account_has_no_profile() -> None:
    service, unit_of_work = _service(_profile(OTHER_USER, "someone_else"))

    with pytest.raises(UserProfileNotFoundError):
        asyncio.run(service.update_profile(OWNER, ProfileChanges(bio="Hello")))

    assert unit_of_work.profiles.updated == []
    assert (unit_of_work.committed, unit_of_work.rolled_back) == (0, 1)
