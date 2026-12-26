from dataclasses import dataclass
from enum import Enum
from typing import Final

from src.modules.user_profiles.application.exceptions import UserProfileNotFoundError
from src.modules.user_profiles.application.unit_of_work import UserProfilesUnitOfWork
from src.modules.user_profiles.domain import Username, UserProfile
from src.shared.domain import UserId


class Unset(Enum):
    """Marks a profile field that a partial update leaves unchanged."""

    UNSET = "UNSET"


UNSET: Final = Unset.UNSET


@dataclass(frozen=True, slots=True, kw_only=True)
class ProfileChanges:
    """The fields a partial profile update supplies.

    A field left as ``UNSET`` keeps its current value. ``UNSET`` is distinct
    from ``None`` because ``bio=None`` is a real change: it clears the bio.
    The avatar is deliberately absent: a client uploads a picture and never
    names one, so ``AvatarService`` changes it.
    """

    username: str | Unset = UNSET
    display_name: str | Unset = UNSET
    bio: str | None | Unset = UNSET
    is_public: bool | Unset = UNSET


class UserProfileService:
    """Use cases for the authenticated user's own profile.

    Callers pass the ``UserId`` they authenticated; the service never takes a
    profile id from the client, so a user can reach only the profile they own.
    """

    def __init__(self, unit_of_work: UserProfilesUnitOfWork) -> None:
        self._unit_of_work = unit_of_work

    async def get_profile(self, user_id: UserId) -> UserProfile:
        profile = await self._unit_of_work.profiles.get_by_user_id(user_id)
        if profile is None:
            raise UserProfileNotFoundError()
        return profile

    async def update_profile(
        self,
        user_id: UserId,
        changes: ProfileChanges,
    ) -> UserProfile:
        """Apply ``changes`` and return the stored profile.

        Raises ``InvalidUsernameError`` or ``InvalidUserProfileError`` for
        values the domain rejects, ``UsernameAlreadyExistsError`` when the new
        username belongs to another profile (also when a concurrent update
        wins the unique constraint), and ``UserProfileNotFoundError`` when the
        account has no profile. Nothing is written in any of those cases.
        """
        # Validated before the transaction opens: it needs no storage.
        new_username = (
            Username(changes.username) if changes.username is not UNSET else None
        )
        async with self._unit_of_work.transaction() as work:
            # Locked so that concurrent partial updates of this profile
            # serialize. Each one then starts from the state the previous one
            # committed; an unlocked read would let the later commit overwrite
            # the earlier one's fields with the stale values it read.
            profile = await work.profiles.get_by_user_id_for_update(user_id)
            if profile is None:
                raise UserProfileNotFoundError()
            profile.update_profile(
                new_username if new_username is not None else profile.username,
                _changed(changes.display_name, profile.display_name),
                avatar_media_id=profile.avatar_media_id,
                bio=_changed(changes.bio, profile.bio),
                is_public=_changed(changes.is_public, profile.is_public),
            )
            await work.profiles.update(profile)
        return profile


def _changed[T](change: T | Unset, current: T) -> T:
    return current if change is UNSET else change
