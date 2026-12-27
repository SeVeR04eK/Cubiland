from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from uuid import UUID

from sqlalchemy import Select
from sqlalchemy.ext.asyncio import AsyncSession

from src.modules.community.application.unit_of_work import CommunityUnitOfWork
from src.modules.community.domain import (
    CompetitionRepository,
    FriendRepository,
    MessageRepository,
    ReportRepository,
    StandingRepository,
)
from src.modules.community.infrastructure.repositories import (
    SqlAlchemyCompetitionRepository,
    SqlAlchemyFriendRepository,
    SqlAlchemyMessageRepository,
    SqlAlchemyReportRepository,
    SqlAlchemyStandingRepository,
)
from src.modules.user_profiles.domain import UserProfileRepository


class SqlAlchemyCommunityUnitOfWork:
    """Repositories sharing one AsyncSession and its transaction."""

    profiles: UserProfileRepository
    reports: ReportRepository
    standings: StandingRepository
    competitions: CompetitionRepository
    friends: FriendRepository
    messages: MessageRepository

    def __init__(
        self,
        session: AsyncSession,
        profiles: UserProfileRepository,
        visible_users: Select[UUID],
    ) -> None:
        self.profiles = profiles
        self.reports = SqlAlchemyReportRepository(session)
        self.standings = SqlAlchemyStandingRepository(session, visible_users)
        self.competitions = SqlAlchemyCompetitionRepository(session, visible_users)
        self.friends = SqlAlchemyFriendRepository(session)
        self.messages = SqlAlchemyMessageRepository(session, visible_users)
        self._session = session

    @asynccontextmanager
    async def transaction(self) -> AsyncIterator[CommunityUnitOfWork]:
        async with self._session.begin():
            yield self
