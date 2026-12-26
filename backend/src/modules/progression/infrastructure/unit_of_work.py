from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from sqlalchemy.ext.asyncio import AsyncSession

from src.modules.progression.application.unit_of_work import ProgressionUnitOfWork
from src.modules.progression.domain import (
    AchievementAwardRepository,
    CompletedChallengeRepository,
    GoalRepository,
)
from src.modules.progression.infrastructure.repositories import (
    SqlAlchemyAchievementAwardRepository,
    SqlAlchemyCompletedChallengeRepository,
    SqlAlchemyGoalRepository,
)


class SqlAlchemyProgressionUnitOfWork:
    """Progression repositories sharing one AsyncSession and its transaction."""

    awards: AchievementAwardRepository
    goals: GoalRepository
    challenges: CompletedChallengeRepository

    def __init__(self, session: AsyncSession) -> None:
        self.awards = SqlAlchemyAchievementAwardRepository(session)
        self.goals = SqlAlchemyGoalRepository(session)
        self.challenges = SqlAlchemyCompletedChallengeRepository(session)
        self._session = session

    @asynccontextmanager
    async def transaction(self) -> AsyncIterator[ProgressionUnitOfWork]:
        async with self._session.begin():
            yield self
