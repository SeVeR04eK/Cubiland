"""Cross-module wiring for the Shop module.

Coins follow from achievements, challenges and completed lessons. The shop knows only the
names of the achievements, so what a user has done is supplied here.
"""

from typing import Annotated

from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from src.composition.progression import (
    get_achievement_service,
    get_challenge_service,
)
from src.composition.user_profiles import current_user_id
from src.infrastructure.database.session import get_session
from src.modules.learning.domain import UserLessonProgressRepository
from src.modules.learning.infrastructure.repositories import (
    SqlAlchemyUserLessonProgressRepository,
)
from src.modules.progression.application.achievement_service import AchievementService
from src.modules.progression.application.challenge_service import ChallengeService
from src.modules.shop.application.shop_service import ShopService
from src.modules.shop.domain import CoinSource, Deed
from src.modules.shop.infrastructure.unit_of_work import SqlAlchemyShopUnitOfWork
from src.modules.shop.presentation.router import build_router
from src.shared.domain import UserId


class RewardedDeeds:
    """Implements the ``Deeds`` port of the shop."""

    def __init__(
        self,
        session: AsyncSession,
        achievements: AchievementService,
        challenges: ChallengeService,
        progress: UserLessonProgressRepository,
    ) -> None:
        self._session = session
        self._achievements = achievements
        self._challenges = challenges
        self._progress = progress

    async def list_for_user(self, user_id: UserId) -> list[Deed]:
        # Both store what is new, each in a transaction of its own.
        achievements = await self._achievements.list_achievements(user_id)
        challenges = await self._challenges.list_completed(user_id)
        async with self._session.begin():
            lessons = await self._progress.list_for_user(user_id)
        return [
            *(
                Deed(CoinSource.ACHIEVEMENT, status.achievement.value, status.earned_at)
                for status in achievements.achievements
                if status.earned_at
            ),
            *(
                Deed(
                    CoinSource.CHALLENGE,
                    f"{item.week.isoformat()} {item.kind}",
                    item.completed_at,
                )
                for item in challenges
            ),
            *(
                Deed(CoinSource.LESSON, str(lesson.lesson_id), lesson.completed_at)
                for lesson in lessons
                if lesson.completed_at
            ),
        ]


async def get_shop_service(
    session: Annotated[AsyncSession, Depends(get_session)],
    achievements: Annotated[AchievementService, Depends(get_achievement_service)],
    challenges: Annotated[ChallengeService, Depends(get_challenge_service)],
) -> ShopService:
    deeds = RewardedDeeds(
        session,
        achievements,
        challenges,
        SqlAlchemyUserLessonProgressRepository(session),
    )
    return ShopService(deeds, SqlAlchemyShopUnitOfWork(session))


def build_shop_router() -> APIRouter:
    return build_router(current_user_id, get_shop_service)
