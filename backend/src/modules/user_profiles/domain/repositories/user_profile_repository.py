from collections.abc import Collection
from typing import Protocol

from src.modules.user_profiles.domain.entities.user_profile import UserProfile
from src.modules.user_profiles.domain.value_objects.user_profile_id import UserProfileId
from src.modules.user_profiles.domain.value_objects.username import Username
from src.shared.domain import UserId


class UserProfileRepository(Protocol):
    async def get_by_id(self, profile_id: UserProfileId) -> UserProfile | None: ...

    async def get_by_user_id(self, user_id: UserId) -> UserProfile | None: ...

    async def get_by_user_id_for_update(
        self,
        user_id: UserId,
    ) -> UserProfile | None:
        """Load the user's profile and lock it until the transaction ends.

        Used before a read-modify-write, so that concurrent updates of the same
        profile serialize instead of overwriting each other with stale state.
        """
        ...

    async def get_by_username(self, username: Username) -> UserProfile | None: ...

    async def list_by_user_ids(self, user_ids: Collection[UserId]) -> list[UserProfile]:
        """The profiles of these users, in no particular order."""
        ...

    async def list_hidden(self) -> list[UserProfile]:
        """Those that an administrator has hidden, the latest first."""
        ...

    async def add(self, profile: UserProfile) -> None: ...

    async def update(self, profile: UserProfile) -> None: ...
