from collections.abc import Sequence

from sqlalchemy import delete, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from src.modules.progression.domain import (
    Achievement,
    AchievementAward,
    ChallengeKind,
    CompletedChallenge,
    Goal,
    GoalKind,
)
from src.modules.progression.infrastructure.models import (
    AchievementAwardModel,
    CompletedChallengeModel,
    GoalModel,
)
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


class SqlAlchemyGoalRepository:
    def __init__(self, session: AsyncSession) -> None:
        self._session = session

    async def list_of(self, user_id: UserId) -> list[Goal]:
        models = await self._session.scalars(
            select(GoalModel).where(GoalModel.user_id == user_id.value)
        )
        return [
            Goal(
                user_id=UserId(model.user_id),
                kind=GoalKind(model.kind),
                target=model.target,
                set_at=model.set_at,
            )
            for model in models
        ]

    async def put(self, goal: Goal) -> None:
        added = insert(GoalModel).values(
            user_id=goal.user_id.value,
            kind=goal.kind.value,
            target=goal.target,
            set_at=goal.set_at,
        )
        await self._session.execute(
            added.on_conflict_do_update(
                index_elements=[GoalModel.user_id, GoalModel.kind],
                set_={
                    "target": added.excluded.target,
                    "set_at": added.excluded.set_at,
                },
                where=GoalModel.target != added.excluded.target,
            )
        )

    async def remove(self, user_id: UserId, kind: GoalKind) -> None:
        await self._session.execute(
            delete(GoalModel).where(
                GoalModel.user_id == user_id.value, GoalModel.kind == kind.value
            )
        )


class SqlAlchemyCompletedChallengeRepository:
    def __init__(self, session: AsyncSession) -> None:
        self._session = session

    async def list_of(self, user_id: UserId) -> list[CompletedChallenge]:
        models = await self._session.scalars(
            select(CompletedChallengeModel)
            .where(CompletedChallengeModel.user_id == user_id.value)
            .order_by(CompletedChallengeModel.completed_at)
        )
        return [
            CompletedChallenge(
                user_id=UserId(model.user_id),
                week=model.week,
                kind=ChallengeKind(model.kind),
                completed_at=model.completed_at,
            )
            for model in models
        ]

    async def add(self, completed: Sequence[CompletedChallenge]) -> None:
        # Two requests can find the same challenge completed at the same time.
        await self._session.execute(
            insert(CompletedChallengeModel)
            .values(
                [
                    {
                        "user_id": item.user_id.value,
                        "week": item.week,
                        "kind": item.kind.value,
                        "completed_at": item.completed_at,
                    }
                    for item in completed
                ]
            )
            .on_conflict_do_nothing()
        )
