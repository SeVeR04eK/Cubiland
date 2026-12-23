from typing import Protocol

from src.modules.user_profiles.domain.entities.user_settings import UserSettings
from src.shared.domain import UserId


class UserSettingsRepository(Protocol):
    async def get(self, user_id: UserId) -> UserSettings | None: ...

    async def get_or_add_for_update(self, settings: UserSettings) -> UserSettings:
        """Return the user's stored settings, adding ``settings`` if there are none.

        The record is locked until the transaction ends, so that concurrent
        partial updates serialize, also when they are the user's first ones.
        """
        ...

    async def update(self, settings: UserSettings) -> None: ...
