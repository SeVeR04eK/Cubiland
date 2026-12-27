from collections.abc import Sequence
from dataclasses import dataclass
from datetime import datetime
from enum import StrEnum
from typing import Protocol
from uuid import UUID

from src.modules.solving.domain.entities import Solve
from src.modules.solving.domain.puzzle import Puzzle
from src.shared.domain import UserId


class SolveSort(StrEnum):
    SOLVED_AT = "solved_at"
    DURATION_MS = "duration_ms"


class SortOrder(StrEnum):
    ASC = "asc"
    DESC = "desc"


@dataclass(frozen=True, slots=True, kw_only=True)
class SolveFilter:
    """Which of a user's solves to read. Both time limits are inclusive."""

    session_id: UUID | None = None
    puzzle: Puzzle | None = None
    solved_from: datetime | None = None
    solved_to: datetime | None = None


class SolveRepository(Protocol):
    """Every method is limited to one user, so no solve of another can leak."""

    async def list_solves(
        self,
        user_id: UserId,
        solve_filter: SolveFilter,
        *,
        sort_by: SolveSort,
        sort_order: SortOrder,
        limit: int,
        offset: int,
    ) -> list[Solve]: ...

    async def count_solves(self, user_id: UserId, solve_filter: SolveFilter) -> int: ...

    async def get(self, user_id: UserId, solve_id: UUID) -> Solve | None: ...

    async def get_for_update(self, user_id: UserId, solve_id: UUID) -> Solve | None:
        """Load the solve and lock it until the transaction ends."""
        ...

    async def add(self, solve: Solve) -> bool:
        """Store the solve, or return False if its id is already in use."""
        ...

    async def add_all(self, solves: Sequence[Solve]) -> None:
        """Store new solves whose ids the application has chosen."""
        ...

    async def list_like(
        self, user_id: UserId, puzzle: Puzzle, solves: Sequence[Solve]
    ) -> list[Solve]:
        """Return stored solves of this cube that may be the same as these.

        They have the duration of one of them and are from the same period, to
        the second.
        """
        ...

    async def update(self, solve: Solve) -> None: ...

    async def delete(self, user_id: UserId, solve_id: UUID) -> bool:
        """Return whether there was such a solve."""
        ...
