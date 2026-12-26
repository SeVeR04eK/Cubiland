from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from sqlalchemy.ext.asyncio import AsyncSession

from src.modules.community.application.unit_of_work import CommunityUnitOfWork
from src.modules.community.domain import ReportRepository
from src.modules.community.infrastructure.repositories import (
    SqlAlchemyReportRepository,
)
from src.modules.user_profiles.domain import UserProfileRepository


class SqlAlchemyCommunityUnitOfWork:
    """Reports and profiles sharing one AsyncSession and its transaction."""

    profiles: UserProfileRepository
    reports: ReportRepository

    def __init__(self, session: AsyncSession, profiles: UserProfileRepository) -> None:
        self.profiles = profiles
        self.reports = SqlAlchemyReportRepository(session)
        self._session = session

    @asynccontextmanager
    async def transaction(self) -> AsyncIterator[CommunityUnitOfWork]:
        async with self._session.begin():
            yield self
