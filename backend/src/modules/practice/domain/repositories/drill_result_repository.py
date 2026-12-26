from collections.abc import Sequence
from datetime import datetime
from typing import Protocol
from uuid import UUID

from src.modules.practice.domain.entities import Drill, DrillResult
from src.shared.domain import UserId, WeekCount


class DrillResultRepository(Protocol):
    """Reading is limited to one user, so no result of another can leak."""

    async def get(self, user_id: UserId, result_id: UUID) -> DrillResult | None: ...

    async def list_latest(self, user_id: UserId) -> list[DrillResult]:
        """The newest result of each drill the user has finished."""
        ...

    async def get_best(self, user_id: UserId, drill: Drill) -> DrillResult | None:
        """The result with the most successes; of equal ones, the first."""
        ...

    async def count_by_week(
        self, user_id: UserId, *, since: datetime, numbers: Sequence[int]
    ) -> list[WeekCount]:
        """Count the results of each week, and find when they reached a number."""
        ...

    async def add(self, result: DrillResult) -> bool:
        """Store the result, or return False if its id is already in use."""
        ...
