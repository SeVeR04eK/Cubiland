from collections.abc import AsyncIterator, Mapping, Sequence
from dataclasses import dataclass
from datetime import datetime
from typing import Protocol
from uuid import UUID

from src.modules.solving.domain.puzzle import SolveSource
from src.shared.domain import UserId, WeekCount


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
    """Consecutive solves. ``total_ms`` and ``fastest_ms`` leave out DNFs.

    ``last_times_ms`` are the times of the solves that the session of the last
    one ends with there, oldest first. None stands for a DNF.
    """

    first_solved_at: datetime
    last_solved_at: datetime
    solve_count: int
    dnf_count: int
    total_ms: int
    fastest_ms: int | None
    last_times_ms: Sequence[int | None]


@dataclass(frozen=True, slots=True, kw_only=True)
class SolvePeriod:
    """The solves of one period. ``total_ms`` and ``fastest_ms`` leave out DNFs."""

    starts_at: datetime
    solve_count: int
    dnf_count: int
    total_ms: int
    fastest_ms: int | None


@dataclass(frozen=True, slots=True, kw_only=True)
class SessionTimes:
    """Consecutive solves of one session, newest first. None stands for a DNF."""

    session_id: UUID
    times_ms: Sequence[int | None]
    solved_at: Sequence[datetime]


@dataclass(frozen=True, slots=True, kw_only=True)
class SolveMilestones:
    """When a user's solves reached a number or first beat a time.

    What has not happened yet is missing from the mappings.
    """

    solve_count: int
    # Of the 3×3×3; None without a solve that is not a DNF.
    best_ms: int | None
    # By number: 100 has the time of the hundredth solve.
    reached_at: Mapping[int, datetime]
    # By limit in milliseconds, which the time of a 3×3×3 has to be below.
    beaten_at: Mapping[int, datetime]


class SolveResultRepository(Protocol):
    """Reads solves as results, for other modules to calculate with.

    The time of a result includes the penalty. Solves are ordered as in the
    solve history: by ``solved_at``, and by ``id`` where that is equal. Every
    method is limited to one user. A session of another user contains nothing.
    """

    async def summarize(self, user_id: UserId, source: SolveSource) -> SolveSummary: ...

    async def summarize_groups(
        self,
        user_id: UserId,
        source: SolveSource,
        *,
        max_groups: int,
        last_times: int,
    ) -> list[SolveGroup]:
        """Split the solves, oldest first, into groups of the same size.

        The size is the smallest that needs no more than ``max_groups``, so up
        to that many solves have a group each. Only the last can be smaller.
        Each comes with up to ``last_times`` times that lead to its last solve.
        """
        ...

    async def summarize_periods(
        self, user_id: UserId, source: SolveSource, *, starts: Sequence[datetime]
    ) -> list[SolvePeriod]:
        """Add up the solves of each period, the newest first.

        A period ends where the next one begins, and the last one has no end.
        ``starts`` is in order. Periods without solves are left out, and so are
        the solves before the first.
        """
        ...

    def newest_times(
        self, user_id: UserId, source: SolveSource, *, limit: int
    ) -> AsyncIterator[SessionTimes]:
        """Read the times of the newest solves in parts, session by session.

        The session with the newest solve comes first.
        """
        ...

    async def newest_step_times(
        self, user_id: UserId, source: SolveSource, *, limit: int
    ) -> list[tuple[int, ...]]:
        """Read how long each step took in the newest solves that have steps.

        They all have as many steps as the newest of them. DNFs are left out.
        """
        ...

    async def find_milestones(
        self, user_id: UserId, *, counts: Sequence[int], limits_ms: Sequence[int]
    ) -> SolveMilestones:
        """Count the solves of every cube, but look only at times of the 3×3×3."""
        ...

    async def count_by_week(
        self, user_id: UserId, *, since: datetime, numbers: Sequence[int]
    ) -> list[WeekCount]:
        """Count the solves of each week, and find when they reached a number."""
        ...

    async def count_days_by_week(
        self, user_id: UserId, *, since: datetime, numbers: Sequence[int]
    ) -> list[WeekCount]:
        """The same for the days, in UTC, that have a solve."""
        ...
