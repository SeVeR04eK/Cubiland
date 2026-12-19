from src.modules.identity.application.account_profiles import AccountProfile
from src.modules.identity.application.exceptions import (
    InvalidAccountProfileError,
    UsernameUnavailableError,
)
from src.modules.identity.domain.value_objects.user_id import UserId
from src.modules.user_profiles.domain import (
    InvalidUsernameError,
    InvalidUserProfileError,
    Username,
    UsernameAlreadyExistsError,
    UserProfile,
    UserProfileRepository,
)


class UserProfilesAccountProfiles:
    """User Profiles' implementation of Identity's ``AccountProfiles`` port.

    Translates between Identity's plain-string contract and this module's
    domain model, and maps this module's errors to the Identity application
    errors the port promises. ``profiles`` must be bound to the identity unit
    of work's session so profile writes join its transaction.
    """

    def __init__(self, profiles: UserProfileRepository) -> None:
        self._profiles = profiles

    def normalize_username(self, username: str) -> str:
        return _username(username).value

    async def is_username_taken(self, username: str) -> bool:
        return await self._profiles.get_by_username(_username(username)) is not None

    async def find_user_id_by_username(self, username: str) -> UserId | None:
        profile = await self._profiles.get_by_username(_username(username))
        return profile.user_id if profile is not None else None

    async def create_profile(
        self,
        user_id: UserId,
        username: str,
        display_name: str | None,
    ) -> AccountProfile:
        username_value = _username(username)
        try:
            profile = UserProfile.create(
                user_id,
                username_value,
                # The username doubles as the display name until the user sets
                # one, matching what registration has always stored.
                display_name or username_value.value,
            )
        except InvalidUserProfileError as error:
            raise InvalidAccountProfileError(str(error)) from error
        try:
            await self._profiles.add(profile)
        except UsernameAlreadyExistsError as error:
            raise UsernameUnavailableError() from error
        return AccountProfile(
            username=profile.username.value,
            display_name=profile.display_name,
        )


def _username(raw: str) -> Username:
    try:
        return Username(raw)
    except InvalidUsernameError as error:
        raise InvalidAccountProfileError(str(error)) from error
