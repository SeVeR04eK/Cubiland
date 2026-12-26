from collections.abc import Sequence
from datetime import datetime
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.dialects.postgresql import distinct_on, insert
from sqlalchemy.ext.asyncio import AsyncSession

from src.infrastructure.database.weeks import count_by_week
from src.modules.practice.domain import Drill, DrillResult
from src.modules.practice.infrastructure.models import DrillResultModel
from src.shared.domain import UserId, WeekCount


class SqlAlchemyDrillResultRepository:
    def __init__(self, session: AsyncSession) -> None:
        self._session = session

    async def get(self, user_id: UserId, result_id: UUID) -> DrillResult | None:
        model = await self._session.scalar(
            select(DrillResultModel).where(
                DrillResultModel.id == result_id,
                DrillResultModel.user_id == user_id.value,
            )
        )
        return _result_from_model(model) if model is not None else None

    async def list_latest(self, user_id: UserId) -> list[DrillResult]:
        models = await self._session.scalars(
            select(DrillResultModel)
            .ext(distinct_on(DrillResultModel.drill))
            .where(DrillResultModel.user_id == user_id.value)
            .order_by(
                DrillResultModel.drill,
                DrillResultModel.finished_at.desc(),
                # Equal times need a fixed order too.
                DrillResultModel.id.desc(),
            )
        )
        return [_result_from_model(model) for model in models]

    async def get_best(self, user_id: UserId, drill: Drill) -> DrillResult | None:
        model = await self._session.scalar(
            select(DrillResultModel)
            .where(
                DrillResultModel.user_id == user_id.value,
                DrillResultModel.drill == drill.value,
                DrillResultModel.success_count.is_not(None),
            )
            .order_by(
                DrillResultModel.success_count.desc(),
                DrillResultModel.finished_at,
                DrillResultModel.id,
            )
            .limit(1)
        )
        return _result_from_model(model) if model is not None else None

    async def count_by_week(
        self, user_id: UserId, *, since: datetime, numbers: Sequence[int]
    ) -> list[WeekCount]:
        results = (
            select(DrillResultModel.finished_at.label("moment"))
            .where(
                DrillResultModel.user_id == user_id.value,
                DrillResultModel.finished_at >= since,
            )
            .subquery()
        )
        return await count_by_week(self._session, results, numbers)

    async def add(self, result: DrillResult) -> bool:
        # ON CONFLICT tells a taken id apart from every other integrity error.
        # If the other INSERT is not committed yet, this one waits for it.
        inserted = await self._session.scalar(
            insert(DrillResultModel)
            .values(
                id=result.id,
                user_id=result.user_id.value,
                drill=result.drill.value,
                case_id=result.case_id,
                attempt_count=result.attempt_count,
                success_count=result.success_count,
                average_ms=result.average_ms,
                finished_at=result.finished_at,
                created_at=result.created_at,
            )
            .on_conflict_do_nothing(index_elements=[DrillResultModel.id])
            .returning(DrillResultModel.id)
        )
        return inserted is not None


def _result_from_model(model: DrillResultModel) -> DrillResult:
    return DrillResult(
        id=model.id,
        user_id=UserId(model.user_id),
        drill=Drill(model.drill),
        case_id=model.case_id,
        attempt_count=model.attempt_count,
        success_count=model.success_count,
        average_ms=model.average_ms,
        finished_at=model.finished_at,
        created_at=model.created_at,
    )
