from contextlib import AbstractAsyncContextManager
from typing import Protocol

from src.modules.community.domain import ReportRepository, StandingRepository
from src.modules.user_profiles.domain import UserProfileRepository


class CommunityUnitOfWork(Protocol):
    """What users see of each other, with one transaction."""

    profiles: UserProfileRepository
    reports: ReportRepository
    standings: StandingRepository

    def transaction(self) -> AbstractAsyncContextManager[CommunityUnitOfWork]: ...
