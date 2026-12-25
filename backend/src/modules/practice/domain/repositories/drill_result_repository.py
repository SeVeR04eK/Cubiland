from typing import Protocol
from uuid import UUID

from src.modules.practice.domain.entities import DrillResult
from src.shared.domain import UserId


class DrillResultRepository(Protocol):
    """Reading is limited to one user, so no result of another can leak."""

    async def get(self, user_id: UserId, result_id: UUID) -> DrillResult | None: ...

    async def list_latest(self, user_id: UserId) -> list[DrillResult]:
        """The newest result of each drill the user has finished."""
        ...

    async def add(self, result: DrillResult) -> bool:
        """Store the result, or return False if its id is already in use."""
        ...
