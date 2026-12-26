from collections.abc import Sequence
from datetime import datetime
from uuid import UUID

from sqlalchemy import BigInteger, ColumnElement, delete, func, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from src.infrastructure.database.weeks import count_by_week, week_in_sql
from src.modules.algorithms.domain import (
    AlgorithmAttempt,
    CaseAttempts,
    CaseMark,
    CaseRecord,
    ChosenAlgorithm,
    Mark,
    RecentAverage,
)
from src.modules.algorithms.infrastructure.models import (
    AlgorithmAttemptModel,
    CaseMarkModel,
    ChosenAlgorithmModel,
)
from src.shared.domain import UserId, WeekCount


class SqlAlchemyAlgorithmAttemptRepository:
    def __init__(self, session: AsyncSession) -> None:
        self._session = session

    async def get(self, user_id: UserId, attempt_id: UUID) -> AlgorithmAttempt | None:
        model = await self._session.scalar(
            select(AlgorithmAttemptModel).where(
                AlgorithmAttemptModel.id == attempt_id,
                AlgorithmAttemptModel.user_id == user_id.value,
            )
        )
        return _attempt_from_model(model) if model is not None else None

    async def list_latest(
        self, user_id: UserId, case_id: str, *, limit: int
    ) -> CaseAttempts:
        # One statement, so that a save cannot come between the attempts and
        # their record. The windows cover all attempts, whatever the limit.
        rows = await self._session.execute(
            select(
                AlgorithmAttemptModel,
                func.min(AlgorithmAttemptModel.duration_ms).over(),
                func.count().over(),
                func.min(AlgorithmAttemptModel.performed_at).over(),
            )
            .where(
                AlgorithmAttemptModel.user_id == user_id.value,
                AlgorithmAttemptModel.case_id == case_id,
            )
            .order_by(
                AlgorithmAttemptModel.performed_at.desc(),
                # Equal times need a fixed order too.
                AlgorithmAttemptModel.id.desc(),
            )
            .limit(limit)
        )
        latest: list[AlgorithmAttempt] = []
        record: CaseRecord | None = None
        for model, best_ms, attempt_count, first_performed_at in rows:
            latest.append(_attempt_from_model(model))
            record = CaseRecord(
                case_id=case_id,
                best_ms=best_ms,
                attempt_count=attempt_count,
                first_performed_at=first_performed_at,
            )
        return CaseAttempts(latest, record)

    async def list_records(self, user_id: UserId) -> list[CaseRecord]:
        rows = await self._session.execute(
            select(
                AlgorithmAttemptModel.case_id,
                func.min(AlgorithmAttemptModel.duration_ms),
                func.count(),
                func.min(AlgorithmAttemptModel.performed_at),
            )
            .where(AlgorithmAttemptModel.user_id == user_id.value)
            .group_by(AlgorithmAttemptModel.case_id)
            .order_by(AlgorithmAttemptModel.case_id)
        )
        return [
            CaseRecord(
                case_id=case_id,
                best_ms=best_ms,
                attempt_count=attempt_count,
                first_performed_at=first_performed_at,
            )
            for case_id, best_ms, attempt_count, first_performed_at in rows
        ]

    async def list_slowest(
        self, user_id: UserId, *, newest: int, limit: int
    ) -> list[RecentAverage]:
        attempts = (
            select(
                AlgorithmAttemptModel.case_id,
                AlgorithmAttemptModel.duration_ms,
                func.row_number()
                .over(
                    partition_by=AlgorithmAttemptModel.case_id,
                    order_by=(
                        AlgorithmAttemptModel.performed_at.desc(),
                        AlgorithmAttemptModel.id.desc(),
                    ),
                )
                .label("place"),
            )
            .where(AlgorithmAttemptModel.user_id == user_id.value)
            .subquery()
        )
        case_id: ColumnElement[str] = attempts.c.case_id
        average = func.avg(attempts.c.duration_ms)
        rows = await self._session.execute(
            select(case_id, func.round(average, type_=BigInteger))
            .where(attempts.c.place <= newest)
            .group_by(case_id)
            .order_by(average.desc(), case_id)
            .limit(limit)
        )
        return [
            RecentAverage(case_id=slow_case_id, average_ms=int(average_ms))
            for slow_case_id, average_ms in rows
        ]

    async def count_by_week(
        self, user_id: UserId, *, since: datetime, numbers: Sequence[int]
    ) -> list[WeekCount]:
        attempts = (
            select(AlgorithmAttemptModel.performed_at.label("moment"))
            .where(
                AlgorithmAttemptModel.user_id == user_id.value,
                AlgorithmAttemptModel.performed_at >= since,
            )
            .subquery()
        )
        return await count_by_week(self._session, attempts, numbers)

    async def count_cases_by_week(
        self, user_id: UserId, *, since: datetime, numbers: Sequence[int]
    ) -> list[WeekCount]:
        attempts = (
            select(
                AlgorithmAttemptModel.case_id,
                AlgorithmAttemptModel.performed_at,
                week_in_sql(AlgorithmAttemptModel.performed_at.expression).label(
                    "week"
                ),
            )
            .where(
                AlgorithmAttemptModel.user_id == user_id.value,
                AlgorithmAttemptModel.performed_at >= since,
            )
            .subquery()
        )
        cases = (
            select(func.min(attempts.c.performed_at).label("moment"))
            .group_by(attempts.c.week, attempts.c.case_id)
            .subquery()
        )
        return await count_by_week(self._session, cases, numbers)

    async def add(self, attempt: AlgorithmAttempt) -> bool:
        # ON CONFLICT tells a taken id apart from every other integrity error.
        # If the other INSERT is not committed yet, this one waits for it.
        inserted = await self._session.scalar(
            insert(AlgorithmAttemptModel)
            .values(
                id=attempt.id,
                user_id=attempt.user_id.value,
                case_id=attempt.case_id,
                duration_ms=attempt.duration_ms,
                performed_at=attempt.performed_at,
                created_at=attempt.created_at,
            )
            .on_conflict_do_nothing(index_elements=[AlgorithmAttemptModel.id])
            .returning(AlgorithmAttemptModel.id)
        )
        return inserted is not None


class SqlAlchemyCaseMarkRepository:
    def __init__(self, session: AsyncSession) -> None:
        self._session = session

    async def list_of(self, user_id: UserId) -> list[CaseMark]:
        models = await self._session.scalars(
            select(CaseMarkModel)
            .where(CaseMarkModel.user_id == user_id.value)
            .order_by(CaseMarkModel.case_id)
        )
        return [
            CaseMark(
                user_id=user_id,
                case_id=model.case_id,
                mark=Mark(model.mark),
                marked_at=model.marked_at,
            )
            for model in models
        ]

    async def put(self, mark: CaseMark) -> None:
        added = insert(CaseMarkModel).values(
            user_id=mark.user_id.value,
            case_id=mark.case_id,
            mark=mark.mark.value,
            marked_at=mark.marked_at,
        )
        await self._session.execute(
            added.on_conflict_do_update(
                index_elements=[CaseMarkModel.user_id, CaseMarkModel.case_id],
                set_={
                    "mark": added.excluded.mark,
                    "marked_at": added.excluded.marked_at,
                },
                where=CaseMarkModel.mark != added.excluded.mark,
            )
        )

    async def remove(self, user_id: UserId, case_id: str) -> None:
        await self._session.execute(
            delete(CaseMarkModel).where(
                CaseMarkModel.user_id == user_id.value,
                CaseMarkModel.case_id == case_id,
            )
        )


class SqlAlchemyChosenAlgorithmRepository:
    def __init__(self, session: AsyncSession) -> None:
        self._session = session

    async def list_of(self, user_id: UserId) -> list[ChosenAlgorithm]:
        models = await self._session.scalars(
            select(ChosenAlgorithmModel)
            .where(ChosenAlgorithmModel.user_id == user_id.value)
            .order_by(ChosenAlgorithmModel.case_id)
        )
        return [
            ChosenAlgorithm(
                user_id=user_id,
                case_id=model.case_id,
                moves=model.moves,
                chosen_at=model.chosen_at,
            )
            for model in models
        ]

    async def put(self, chosen: ChosenAlgorithm) -> None:
        added = insert(ChosenAlgorithmModel).values(
            user_id=chosen.user_id.value,
            case_id=chosen.case_id,
            moves=chosen.moves,
            chosen_at=chosen.chosen_at,
        )
        await self._session.execute(
            added.on_conflict_do_update(
                index_elements=[
                    ChosenAlgorithmModel.user_id,
                    ChosenAlgorithmModel.case_id,
                ],
                set_={
                    "moves": added.excluded.moves,
                    "chosen_at": added.excluded.chosen_at,
                },
                where=ChosenAlgorithmModel.moves != added.excluded.moves,
            )
        )

    async def remove(self, user_id: UserId, case_id: str) -> None:
        await self._session.execute(
            delete(ChosenAlgorithmModel).where(
                ChosenAlgorithmModel.user_id == user_id.value,
                ChosenAlgorithmModel.case_id == case_id,
            )
        )


def _attempt_from_model(model: AlgorithmAttemptModel) -> AlgorithmAttempt:
    return AlgorithmAttempt(
        id=model.id,
        user_id=UserId(model.user_id),
        case_id=model.case_id,
        duration_ms=model.duration_ms,
        performed_at=model.performed_at,
        created_at=model.created_at,
    )
