from contextlib import AbstractAsyncContextManager
from typing import Protocol

from src.modules.community.domain import ReportRepository
from src.modules.user_profiles.domain import UserProfileRepository


class CommunityUnitOfWork(Protocol):
    """The reports and the profiles they are about, with one transaction."""

    profiles: UserProfileRepository
    reports: ReportRepository

    def transaction(self) -> AbstractAsyncContextManager[CommunityUnitOfWork]: ...
