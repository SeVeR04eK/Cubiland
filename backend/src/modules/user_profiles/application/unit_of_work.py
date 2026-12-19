from contextlib import AbstractAsyncContextManager
from typing import Protocol

from src.modules.user_profiles.domain.repositories import UserProfileRepository


class UserProfilesUnitOfWork(Protocol):
    """User Profiles repositories that share one database transaction.

    Reads may use ``profiles`` directly. Writes run inside ``transaction()``,
    which commits when the block exits normally and rolls back when it raises.
    """

    profiles: UserProfileRepository

    def transaction(self) -> AbstractAsyncContextManager[UserProfilesUnitOfWork]: ...
