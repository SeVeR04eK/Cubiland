from contextlib import AbstractAsyncContextManager
from typing import Protocol

from src.modules.identity.domain.repositories.refresh_session_repository import (
    RefreshSessionRepository,
)
from src.modules.identity.domain.repositories.user_repository import UserRepository
from src.modules.user_profiles.domain import UserProfileRepository


class IdentityUnitOfWork(Protocol):
    users: UserRepository
    profiles: UserProfileRepository
    sessions: RefreshSessionRepository

    def transaction(self) -> AbstractAsyncContextManager["IdentityUnitOfWork"]: ...
