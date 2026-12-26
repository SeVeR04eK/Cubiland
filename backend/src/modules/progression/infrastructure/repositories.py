from collections.abc import Sequence

from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from src.modules.progression.domain import Achievement, AchievementAward
from src.modules.progression.infrastructure.models import AchievementAwardModel
from src.shared.domain import UserId


class SqlAlchemyAchievementAwardRepository:
    def __init__(self, session: AsyncSession) -> None:
        self._session = session

    async def list_for_user(self, user_id: UserId) -> list[AchievementAward]:
        models = await self._session.scalars(
            select(AchievementAwardModel)
            .where(AchievementAwardModel.user_id == user_id.value)
            .order_by(
                AchievementAwardModel.earned_at, AchievementAwardModel.achievement
            )
        )
        return [
            AchievementAward(
                user_id=UserId(model.user_id),
                achievement=Achievement(model.achievement),
                earned_at=model.earned_at,
                created_at=model.created_at,
            )
            for model in models
        ]

    async def add(self, awards: Sequence[AchievementAward]) -> None:
        # Two requests can find the same achievement at the same time.
        await self._session.execute(
            insert(AchievementAwardModel)
            .values(
                [
                    {
                        "user_id": award.user_id.value,
                        "achievement": award.achievement.value,
                        "earned_at": award.earned_at,
                        "created_at": award.created_at,
                    }
                    for award in awards
                ]
            )
            .on_conflict_do_nothing()
        )
