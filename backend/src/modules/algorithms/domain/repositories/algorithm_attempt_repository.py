from typing import Protocol
from uuid import UUID

from src.modules.algorithms.domain.entities import (
    AlgorithmAttempt,
    CaseAttempts,
    CaseRecord,
    RecentAverage,
)
from src.shared.domain import UserId


class AlgorithmAttemptRepository(Protocol):
    """Reading is limited to one user, so no attempt of another can leak."""

    async def get(
        self, user_id: UserId, attempt_id: UUID
    ) -> AlgorithmAttempt | None: ...

    async def list_latest(
        self, user_id: UserId, case_id: str, *, limit: int
    ) -> CaseAttempts:
        """The newest attempts at one case, newest first, and its record.

        Both describe the same attempts, also while another one is saved.
        """
        ...

    async def list_records(self, user_id: UserId) -> list[CaseRecord]:
        """The records of all cases the user has tried."""
        ...

    async def list_slowest(
        self, user_id: UserId, *, newest: int, limit: int
    ) -> list[RecentAverage]:
        """The cases with the longest mean time, slowest first.

        Only the ``newest`` attempts at each case count.
        """
        ...

    async def add(self, attempt: AlgorithmAttempt) -> bool:
        """Store the attempt, or return False if its id is already in use."""
        ...
