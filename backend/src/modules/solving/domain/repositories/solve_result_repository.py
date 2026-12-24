from collections.abc import AsyncIterator, Sequence
from dataclasses import dataclass
from datetime import datetime
from typing import Protocol
from uuid import UUID

from src.shared.domain import UserId


@dataclass(frozen=True, slots=True, kw_only=True)
class FastestSolve:
    solve_id: UUID
    time_ms: int
    solved_at: datetime


@dataclass(frozen=True, slots=True, kw_only=True)
class SolveSummary:
    """``total_ms`` adds up the solves that are not a DNF."""

    solve_count: int
    dnf_count: int
    total_ms: int
    # None without a solve that is not a DNF.
    fastest: FastestSolve | None


@dataclass(frozen=True, slots=True, kw_only=True)
class SolveGroup:
    """Consecutive solves. ``total_ms`` and ``fastest_ms`` leave out DNFs."""

    first_solved_at: datetime
    last_solved_at: datetime
    solve_count: int
    dnf_count: int
    total_ms: int
    fastest_ms: int | None


class SolveResultRepository(Protocol):
    """Reads solves as results, for other modules to calculate with.

    The time of a result includes the penalty. Solves are ordered as in the
    solve history: by ``solved_at``, and by ``id`` where that is equal. Every
    method is limited to one user, and to one session if ``session_id`` is
    given. A session of another user contains nothing.
    """

    async def summarize(
        self, user_id: UserId, session_id: UUID | None
    ) -> SolveSummary: ...

    async def summarize_groups(
        self, user_id: UserId, session_id: UUID | None, *, max_groups: int
    ) -> list[SolveGroup]:
        """Split the solves, oldest first, into groups of the same size.

        The size is the smallest that needs no more than ``max_groups``, so up
        to that many solves have a group each. Only the last can be smaller.
        """
        ...

    def newest_times(
        self, user_id: UserId, session_id: UUID | None, *, limit: int
    ) -> AsyncIterator[tuple[UUID, Sequence[int | None]]]:
        """Read the times of the newest solves in parts, session by session.

        Each part belongs to the session it is given with. The session with the
        newest solve comes first, and the solves of a session are newest first.
        None stands for a DNF.
        """
        ...
