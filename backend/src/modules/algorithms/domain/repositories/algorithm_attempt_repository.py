from typing import Protocol
from uuid import UUID

from src.modules.algorithms.domain.entities import AlgorithmAttempt, CaseRecord
from src.shared.domain import UserId


class AlgorithmAttemptRepository(Protocol):
    """Reading is limited to one user, so no attempt of another can leak."""

    async def get(
        self, user_id: UserId, attempt_id: UUID
    ) -> AlgorithmAttempt | None: ...

    async def list_latest(
        self, user_id: UserId, case_id: str, *, limit: int
    ) -> list[AlgorithmAttempt]:
        """The newest attempts at one case, newest first."""
        ...

    async def get_record(self, user_id: UserId, case_id: str) -> CaseRecord | None:
        """The record of one case, or None if the user never tried it."""
        ...

    async def list_records(self, user_id: UserId) -> list[CaseRecord]:
        """The records of all cases the user has tried."""
        ...

    async def add(self, attempt: AlgorithmAttempt) -> bool:
        """Store the attempt, or return False if its id is already in use."""
        ...
