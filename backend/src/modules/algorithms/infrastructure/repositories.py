from uuid import UUID

from sqlalchemy import Select, func, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from src.modules.algorithms.domain import AlgorithmAttempt, CaseRecord
from src.modules.algorithms.infrastructure.models import AlgorithmAttemptModel
from src.shared.domain import UserId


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
    ) -> list[AlgorithmAttempt]:
        models = await self._session.scalars(
            select(AlgorithmAttemptModel)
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
        return [_attempt_from_model(model) for model in models]

    async def get_record(self, user_id: UserId, case_id: str) -> CaseRecord | None:
        rows = await self._session.execute(
            _records_of(user_id).where(AlgorithmAttemptModel.case_id == case_id)
        )
        row = rows.one_or_none()
        return _record_from_row(*row) if row is not None else None

    async def list_records(self, user_id: UserId) -> list[CaseRecord]:
        rows = await self._session.execute(
            _records_of(user_id).order_by(AlgorithmAttemptModel.case_id)
        )
        return [_record_from_row(*row) for row in rows]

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


def _records_of(user_id: UserId) -> Select[str, int, int]:
    return (
        select(
            AlgorithmAttemptModel.case_id,
            func.min(AlgorithmAttemptModel.duration_ms),
            func.count(),
        )
        .where(AlgorithmAttemptModel.user_id == user_id.value)
        .group_by(AlgorithmAttemptModel.case_id)
    )


def _record_from_row(case_id: str, best_ms: int, attempt_count: int) -> CaseRecord:
    return CaseRecord(case_id=case_id, best_ms=best_ms, attempt_count=attempt_count)


def _attempt_from_model(model: AlgorithmAttemptModel) -> AlgorithmAttempt:
    return AlgorithmAttempt(
        id=model.id,
        user_id=UserId(model.user_id),
        case_id=model.case_id,
        duration_ms=model.duration_ms,
        performed_at=model.performed_at,
        created_at=model.created_at,
    )
