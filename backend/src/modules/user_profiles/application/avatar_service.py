from typing import Protocol
from uuid import UUID

from src.modules.user_profiles.application.exceptions import UserProfileNotFoundError
from src.modules.user_profiles.application.unit_of_work import UserProfilesUnitOfWork
from src.modules.user_profiles.domain import UserProfile
from src.shared.domain import UserId


class PictureStore(Protocol):
    """Keeps pictures as long as a profile refers to them."""

    @property
    def is_available(self) -> bool: ...

    async def store(self, data: bytes) -> UUID:
        """Store the picture and return its media id.

        Raises ``InvalidPictureError`` or ``PicturesUnavailableError``.
        """
        ...


class AvatarService:
    """Use cases for the picture of the authenticated user's own profile."""

    def __init__(
        self, unit_of_work: UserProfilesUnitOfWork, pictures: PictureStore
    ) -> None:
        self._unit_of_work = unit_of_work
        self._pictures = pictures

    @property
    def is_available(self) -> bool:
        return self._pictures.is_available

    async def upload(self, user_id: UserId, data: bytes) -> UserProfile:
        # Before the transaction, which would stay open during the upload.
        return await self._change(user_id, await self._pictures.store(data))

    async def remove(self, user_id: UserId) -> UserProfile:
        return await self._change(user_id, None)

    async def _change(self, user_id: UserId, media_id: UUID | None) -> UserProfile:
        async with self._unit_of_work.transaction() as work:
            # Locked for the same reason as in UserProfileService.
            profile = await work.profiles.get_by_user_id_for_update(user_id)
            if profile is None:
                raise UserProfileNotFoundError()
            profile.update_profile(
                profile.username,
                profile.display_name,
                avatar_media_id=media_id,
                bio=profile.bio,
            )
            await work.profiles.update(profile)
        return profile
