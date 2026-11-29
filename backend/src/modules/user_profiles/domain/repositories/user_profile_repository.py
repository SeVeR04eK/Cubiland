from typing import Protocol

from src.modules.identity.domain.value_objects.user_id import UserId
from src.modules.user_profiles.domain.entities.user_profile import UserProfile
from src.modules.user_profiles.domain.value_objects.user_profile_id import UserProfileId
from src.modules.user_profiles.domain.value_objects.username import Username


class UserProfileRepository(Protocol):
    async def get_by_id(self, profile_id: UserProfileId) -> UserProfile | None: ...

    async def get_by_user_id(self, user_id: UserId) -> UserProfile | None: ...

    async def get_by_username(self, username: Username) -> UserProfile | None: ...

    async def add(self, profile: UserProfile) -> None: ...

    async def update(self, profile: UserProfile) -> None: ...
