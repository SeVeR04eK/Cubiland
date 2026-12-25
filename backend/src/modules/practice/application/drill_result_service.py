from dataclasses import dataclass
from datetime import UTC, datetime
from uuid import UUID

from src.modules.practice.application.exceptions import DrillResultIdUnavailableError
from src.modules.practice.application.unit_of_work import PracticeUnitOfWork
from src.modules.practice.domain import Drill, DrillResult
from src.shared.domain import UserId


@dataclass(frozen=True, slots=True, kw_only=True)
class NewDrillResult:
    """A finished drill as the client reports it."""

    id: UUID
    drill: Drill
    attempt_count: int
    finished_at: datetime
    case_id: str | None = None
    success_count: int | None = None
    average_ms: int | None = None


@dataclass(frozen=True, slots=True)
class SavedDrillResult:
    result: DrillResult
    # False when an earlier request had already saved it.
    created: bool


class DrillResultService:
    """Use cases for the authenticated user's own drill results.

    Callers pass the ``UserId`` they authenticated.
    """

    def __init__(self, unit_of_work: PracticeUnitOfWork) -> None:
        self._unit_of_work = unit_of_work

    async def save_result(
        self, user_id: UserId, new: NewDrillResult
    ) -> SavedDrillResult:
        """Save a result once, however often the same id is sent.

        A client that got no answer cannot know whether its result was saved.
        It sends the result again with the same id and gets the stored one back.
        """
        result = DrillResult(
            id=new.id,
            user_id=user_id,
            drill=new.drill,
            case_id=new.case_id,
            attempt_count=new.attempt_count,
            success_count=new.success_count,
            average_ms=new.average_ms,
            finished_at=new.finished_at,
            created_at=datetime.now(UTC),
        )
        async with self._unit_of_work.transaction() as work:
            if await work.results.add(result):
                return SavedDrillResult(result, created=True)
            stored = await work.results.get(user_id, new.id)
            if stored is None:
                raise DrillResultIdUnavailableError()
            return SavedDrillResult(stored, created=False)

    async def list_latest(self, user_id: UserId) -> list[DrillResult]:
        """The newest result of each drill the user has finished."""
        return await self._unit_of_work.results.list_latest(user_id)
