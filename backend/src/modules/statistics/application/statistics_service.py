from dataclasses import dataclass
from datetime import datetime
from uuid import UUID

from src.modules.solving.domain import FastestSolve, SolveResultRepository
from src.modules.statistics.domain import MetricCalculator, MetricResult, mean_ms
from src.shared.domain import UserId

# The best average can be anywhere in the history, so every solve has to be read
# to find it. This keeps the work of one request limited.
MAX_SOLVES_FOR_TIMES = 50_000
# As many as a chart can show apart from each other.
MAX_TREND_POINTS = 100


@dataclass(frozen=True, slots=True, kw_only=True)
class StatisticsOverview:
    solve_count: int
    dnf_count: int
    personal_best: FastestSolve | None
    mean_ms: int | None


@dataclass(frozen=True, slots=True, kw_only=True)
class TimeStatistics:
    solve_count: int
    mean_ms: int | None
    metrics: list[MetricResult]


@dataclass(frozen=True, slots=True, kw_only=True)
class TrendPoint:
    first_solved_at: datetime
    last_solved_at: datetime
    solve_count: int
    dnf_count: int
    mean_ms: int | None
    best_ms: int | None


class StatisticsService:
    """Statistics of the authenticated user's own solves.

    Each covers all of the user's solves, or one session if ``session_id`` is
    given. Nothing is stored: they are calculated from the solves every time, so
    a changed or deleted solve counts at once.
    """

    def __init__(self, solves: SolveResultRepository) -> None:
        self._solves = solves

    async def get_overview(
        self, user_id: UserId, session_id: UUID | None
    ) -> StatisticsOverview:
        summary = await self._solves.summarize(user_id, session_id)
        return StatisticsOverview(
            solve_count=summary.solve_count,
            dnf_count=summary.dnf_count,
            personal_best=summary.fastest,
            mean_ms=mean_ms(summary.total_ms, summary.solve_count - summary.dnf_count),
        )

    async def get_times(
        self, user_id: UserId, session_id: UUID | None
    ) -> TimeStatistics:
        calculator = MetricCalculator()
        # In parts, so that other requests are served between them: the
        # calculation itself blocks the event loop.
        async for solve_session_id, times_ms in self._solves.newest_times(
            user_id, session_id, limit=MAX_SOLVES_FOR_TIMES
        ):
            calculator.add(solve_session_id, times_ms)
        return TimeStatistics(
            solve_count=calculator.solve_count,
            mean_ms=calculator.mean_ms,
            metrics=calculator.results(),
        )

    async def get_trend(
        self, user_id: UserId, session_id: UUID | None
    ) -> list[TrendPoint]:
        """Return the solves, oldest first, in at most ``MAX_TREND_POINTS`` points."""
        groups = await self._solves.summarize_groups(
            user_id, session_id, max_groups=MAX_TREND_POINTS
        )
        return [
            TrendPoint(
                first_solved_at=group.first_solved_at,
                last_solved_at=group.last_solved_at,
                solve_count=group.solve_count,
                dnf_count=group.dnf_count,
                mean_ms=mean_ms(group.total_ms, group.solve_count - group.dnf_count),
                best_ms=group.fastest_ms,
            )
            for group in groups
        ]
