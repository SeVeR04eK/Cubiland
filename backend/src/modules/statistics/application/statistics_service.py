from collections.abc import Iterable
from dataclasses import dataclass
from datetime import datetime
from uuid import UUID

from src.modules.solving.domain import (
    FastestSolve,
    Solve,
    SolveFilter,
    SolveRepository,
    SolveResultRepository,
    SolveSort,
    SortOrder,
)
from src.modules.statistics.domain import (
    Metric,
    MetricCalculator,
    MetricResult,
    Result,
    left_out,
    mean_ms,
)
from src.shared.domain import UserId

# The best average can be anywhere in the history, so every solve has to be read
# to find it. This keeps the work of one request limited.
MAX_SOLVES_FOR_TIMES = 50_000
# How often to look for a best result while its solves keep changing.
MAX_BEST_READS = 3
# As many as a chart can show apart from each other.
MAX_TREND_POINTS = 100


@dataclass(frozen=True, slots=True, kw_only=True)
class StatisticsOverview:
    solve_count: int
    dnf_count: int
    total_ms: int
    personal_best: FastestSolve | None
    mean_ms: int | None


@dataclass(frozen=True, slots=True, kw_only=True)
class TimeStatistics:
    solve_count: int
    mean_ms: int | None
    metrics: list[MetricResult]


@dataclass(frozen=True, slots=True, kw_only=True)
class SolveOfAverage:
    solve: Solve
    is_left_out: bool


@dataclass(frozen=True, slots=True, kw_only=True)
class BestSolves:
    """The solves of a best result, oldest first."""

    metric: Metric
    # None while there are too few solves, which is not a DNF.
    result: Result | None
    solves: list[SolveOfAverage]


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

    def __init__(self, results: SolveResultRepository, solves: SolveRepository) -> None:
        self._results = results
        self._solves = solves

    async def get_overview(
        self, user_id: UserId, session_id: UUID | None
    ) -> StatisticsOverview:
        summary = await self._results.summarize(user_id, session_id)
        return StatisticsOverview(
            solve_count=summary.solve_count,
            dnf_count=summary.dnf_count,
            total_ms=summary.total_ms,
            personal_best=summary.fastest,
            mean_ms=mean_ms(summary.total_ms, summary.solve_count - summary.dnf_count),
        )

    async def get_times(
        self, user_id: UserId, session_id: UUID | None
    ) -> TimeStatistics:
        calculator = await self._calculate(user_id, session_id, Metric)
        return TimeStatistics(
            solve_count=calculator.solve_count,
            mean_ms=calculator.mean_ms,
            metrics=calculator.results(),
        )

    async def get_best_solves(
        self, user_id: UserId, session_id: UUID | None, metric: Metric
    ) -> BestSolves:
        """Return the solves that the best result of a metric consists of."""
        for _ in range(MAX_BEST_READS):
            calculator = await self._calculate(user_id, session_id, [metric])
            best = calculator.best_range(metric)
            if best is None:
                break
            solves = await self._solves.list_solves(
                user_id,
                SolveFilter(session_id=best.session_id),
                sort_by=SolveSort.SOLVED_AT,
                sort_order=SortOrder.DESC,
                limit=best.count,
                offset=best.offset,
            )
            times_ms = [solve.result_ms for solve in solves]
            # Calculated again from these solves. Another result means that the
            # history changed between the two reads, so that they are not the
            # solves of the best one.
            checked = MetricCalculator([metric])
            checked.add(best.session_id, times_ms)
            result = checked.results()[0].best
            if result == calculator.results()[0].best:
                return self._best_solves(metric, result, solves)
        return BestSolves(metric=metric, result=None, solves=[])

    @staticmethod
    def _best_solves(
        metric: Metric, result: Result | None, solves: list[Solve]
    ) -> BestSolves:
        trimmed = left_out(metric, [solve.result_ms for solve in solves])
        return BestSolves(
            metric=metric,
            result=result,
            solves=[
                SolveOfAverage(solve=solve, is_left_out=position in trimmed)
                for position, solve in enumerate(solves)
            ][::-1],
        )

    async def _calculate(
        self, user_id: UserId, session_id: UUID | None, metrics: Iterable[Metric]
    ) -> MetricCalculator:
        calculator = MetricCalculator(metrics)
        # In parts, so that other requests are served between them: the
        # calculation itself blocks the event loop.
        async for solve_session_id, times_ms in self._results.newest_times(
            user_id, session_id, limit=MAX_SOLVES_FOR_TIMES
        ):
            calculator.add(solve_session_id, times_ms)
        return calculator

    async def get_trend(
        self, user_id: UserId, session_id: UUID | None
    ) -> list[TrendPoint]:
        """Return the solves, oldest first, in at most ``MAX_TREND_POINTS`` points."""
        groups = await self._results.summarize_groups(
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
