from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from uuid import UUID, uuid4

import pytest

from src.modules.user_profiles.application.avatar_service import AvatarService
from src.modules.user_profiles.application.exceptions import (
    InvalidPictureError,
    UserProfileNotFoundError,
)
from src.modules.user_profiles.domain import Username, UserProfile
from src.shared.domain import UserId

pytestmark = pytest.mark.anyio

OWNER = UserId.new()


class Profiles:
    def __init__(self, profile: UserProfile) -> None:
        self.profile = profile
        self.updates = 0

    async def get_by_user_id_for_update(self, user_id: UserId) -> UserProfile | None:
        return self.profile if user_id == self.profile.user_id else None

    async def update(self, profile: UserProfile) -> None:
        self.updates += 1


class UnitOfWork:
    def __init__(self, profiles: Profiles) -> None:
        self.profiles = profiles

    @asynccontextmanager
    async def transaction(self) -> AsyncIterator[UnitOfWork]:
        yield self


class Pictures:
    is_available = True

    def __init__(self) -> None:
        self.stored: dict[UUID, bytes] = {}

    async def store(self, data: bytes) -> UUID:
        if data == b"no picture":
            raise InvalidPictureError()
        media_id = uuid4()
        self.stored[media_id] = data
        return media_id


@pytest.fixture
def profiles() -> Profiles:
    return Profiles(
        UserProfile.create(OWNER, Username("player_one"), "Player One", bio="Hello")
    )


async def test_a_picture_is_stored_replaced_and_removed(profiles: Profiles) -> None:
    pictures = Pictures()
    service = AvatarService(UnitOfWork(profiles), pictures)  # type: ignore[arg-type]

    first = (await service.upload(OWNER, b"first")).avatar_media_id
    second = (await service.upload(OWNER, b"second")).avatar_media_id

    assert first is not None and second is not None and first != second
    assert pictures.stored[second] == b"second"
    profile = await service.remove(OWNER)
    assert profile.avatar_media_id is None
    assert (profile.display_name, profile.bio) == ("Player One", "Hello")
    assert profiles.updates == 3


async def test_the_old_picture_stays_when_the_new_file_is_none(
    profiles: Profiles,
) -> None:
    service = AvatarService(UnitOfWork(profiles), Pictures())  # type: ignore[arg-type]
    before = (await service.upload(OWNER, b"first")).avatar_media_id

    with pytest.raises(InvalidPictureError):
        await service.upload(OWNER, b"no picture")

    assert profiles.profile.avatar_media_id == before


async def test_an_account_without_a_profile_has_no_picture(profiles: Profiles) -> None:
    service = AvatarService(UnitOfWork(profiles), Pictures())  # type: ignore[arg-type]
    with pytest.raises(UserProfileNotFoundError):
        await service.remove(UserId.new())
