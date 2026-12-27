"""Cross-module wiring for the Progression module.

Achievements and challenges follow from what other modules have stored. Progression knows only
their domains, so the repositories that read from them are supplied here.
"""

from datetime import date
from typing import Annotated

from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from src.composition.premium_access import build_premium_service
from src.composition.user_profiles import current_user_id
from src.core.config import settings
from src.infrastructure.database.session import get_session
from src.modules.algorithms.infrastructure.repositories import (
    SqlAlchemyAlgorithmAttemptRepository,
)
from src.modules.learning.infrastructure.repositories import (
    SqlAlchemyPublishedCourseRepository,
    SqlAlchemyUserLessonProgressRepository,
)
from src.modules.practice.infrastructure.repositories import (
    SqlAlchemyDrillResultRepository,
)
from src.modules.progression.application.achievement_service import AchievementService
from src.modules.progression.application.activity_reader import ActivityReader
from src.modules.progression.application.challenge_service import (
    ChallengeService,
    WeekReader,
)
from src.modules.progression.application.goal_service import GoalService
from src.modules.progression.infrastructure.unit_of_work import (
    SqlAlchemyProgressionUnitOfWork,
)
from src.modules.progression.presentation.router import build_router
from src.modules.solving.infrastructure.repositories import (
    SqlAlchemySolveResultRepository,
)
from src.shared.clock import SystemClock
from src.shared.domain import UserId, week_of


async def get_achievement_service(
    session: Annotated[AsyncSession, Depends(get_session)],
) -> AchievementService:
    # All of them read in the transaction that stores the achievements.
    activity = ActivityReader(
        solves=SqlAlchemySolveResultRepository(session),
        courses=SqlAlchemyPublishedCourseRepository(session),
        progress=SqlAlchemyUserLessonProgressRepository(session),
        drills=SqlAlchemyDrillResultRepository(session),
        attempts=SqlAlchemyAlgorithmAttemptRepository(session),
    )
    return AchievementService(activity, SqlAlchemyProgressionUnitOfWork(session))


async def get_goal_service(
    session: Annotated[AsyncSession, Depends(get_session)],
) -> GoalService:
    return GoalService(SqlAlchemyProgressionUnitOfWork(session))


class PremiumChallenges:
    """All challenges, for those with Premium and since they have it."""

    def __init__(self, session: AsyncSession) -> None:
        self._premium = build_premium_service(session)

    async def since(self, user_id: UserId) -> date | None:
        if not settings.premium_enabled:
            return date.min
        subscription = await self._premium.find_active(user_id)
        return week_of(subscription.started_at) if subscription else None


async def get_challenge_service(
    session: Annotated[AsyncSession, Depends(get_session)],
) -> ChallengeService:
    weeks = WeekReader(
        solves=SqlAlchemySolveResultRepository(session),
        attempts=SqlAlchemyAlgorithmAttemptRepository(session),
        drills=SqlAlchemyDrillResultRepository(session),
    )
    return ChallengeService(
        weeks,
        SqlAlchemyProgressionUnitOfWork(session),
        SystemClock(),
        PremiumChallenges(session),
    )


def build_progression_router() -> APIRouter:
    return build_router(
        current_user_id,
        get_achievement_service,
        get_goal_service,
        get_challenge_service,
    )
