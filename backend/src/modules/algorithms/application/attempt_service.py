from dataclasses import dataclass
from datetime import UTC, datetime
from uuid import UUID

from src.modules.algorithms.application.exceptions import AttemptIdUnavailableError
from src.modules.algorithms.application.unit_of_work import AlgorithmsUnitOfWork
from src.modules.algorithms.domain import (
    AlgorithmAttempt,
    CaseAttempts,
    CaseRecord,
    RecentAverage,
)
from src.shared.domain import UserId

# The first attempts at a case say little about how fast it is today.
RECENT_ATTEMPTS = 5
# Few enough to practise each of them more than once.
SLOWEST_CASES = 5


@dataclass(frozen=True, slots=True)
class SavedAttempt:
    attempt: AlgorithmAttempt
    # False when an earlier request had already saved it.
    created: bool


class AttemptService:
    """Use cases for the authenticated user's own attempts at algorithms.

    Callers pass the ``UserId`` they authenticated.
    """

    def __init__(self, unit_of_work: AlgorithmsUnitOfWork) -> None:
        self._unit_of_work = unit_of_work

    async def save_attempt(
        self,
        user_id: UserId,
        case_id: str,
        *,
        attempt_id: UUID,
        duration_ms: int,
        performed_at: datetime,
    ) -> SavedAttempt:
        """Save an attempt once, however often the same id is sent.

        A client that got no answer cannot know whether its attempt was saved.
        It sends the attempt again with the same id and gets the stored one back.
        """
        attempt = AlgorithmAttempt(
            id=attempt_id,
            user_id=user_id,
            case_id=case_id,
            duration_ms=duration_ms,
            performed_at=performed_at,
            created_at=datetime.now(UTC),
        )
        async with self._unit_of_work.transaction() as work:
            if await work.attempts.add(attempt):
                return SavedAttempt(attempt, created=True)
            stored = await work.attempts.get(user_id, attempt_id)
            # An attempt at another case is not the one that was sent.
            if stored is None or stored.case_id != case_id:
                raise AttemptIdUnavailableError()
            return SavedAttempt(stored, created=False)

    async def list_attempts(
        self, user_id: UserId, case_id: str, *, limit: int
    ) -> CaseAttempts:
        """The newest attempts at a case, and the record of all of them."""
        return await self._unit_of_work.attempts.list_latest(
            user_id, case_id, limit=limit
        )

    async def list_records(self, user_id: UserId) -> list[CaseRecord]:
        """The best time of every case the user has tried."""
        return await self._unit_of_work.attempts.list_records(user_id)

    async def list_slowest(self, user_id: UserId) -> list[RecentAverage]:
        """The cases that take the user longest these days, slowest first."""
        return await self._unit_of_work.attempts.list_slowest(
            user_id, newest=RECENT_ATTEMPTS, limit=SLOWEST_CASES
        )
