from collections import defaultdict
from collections.abc import Mapping
from dataclasses import dataclass
from datetime import UTC, date, datetime, tzinfo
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
    METRIC_RULES,
    Metric,
    MetricCalculator,
    Result,
    SolveRange,
    TimeDistribution,
    distribute,
    left_out,
    mean_ms,
    month_starts,
    result_of,
)
from src.shared.domain import UserId

# The best average can be anywhere in the history, so every solve has to be read
# to find it. This keeps the work of one request limited.
MAX_SOLVES_FOR_TIMES = 50_000
# How often to look for a best result while its solves keep changing.
MAX_BEST_READS = 3
# As many as a chart can show apart from each other.
MAX_TREND_POINTS = 100
# The times of the steps should say how the user solves now, not a year ago.
MAX_SOLVES_WITH_STEPS = 100
# Ten years. The limit keeps made-up dates of imported solves from costing more.
MAX_MONTHS = 120
# The averages that a trend shows at each of its points.
TREND_METRICS = tuple(metric for metric in Metric if metric is not Metric.SINGLE)


@dataclass(frozen=True, slots=True, kw_only=True)
class StatisticsOverview:
    solve_count: int
    dnf_count: int
    total_ms: int
    personal_best: FastestSolve | None
    mean_ms: int | None


@dataclass(frozen=True, slots=True, kw_only=True)
class BestResult:
    """The best result of a metric, and when its solves were made."""

    result: Result
    session_id: UUID
    first_solved_at: datetime
    last_solved_at: datetime


@dataclass(frozen=True, slots=True, kw_only=True)
class MetricTimes:
    """Both are None while there are too few solves, which is not a DNF."""

    metric: Metric
    current: Result | None
    best: BestResult | None


@dataclass(frozen=True, slots=True, kw_only=True)
class TimeStatistics:
    solve_count: int
    mean_ms: int | None
    metrics: list[MetricTimes]
    # None without a solve that is not a DNF.
    distribution: TimeDistribution | None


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
    # Those that end with the last solve; None with too few solves.
    averages: Mapping[Metric, Result | None]


@dataclass(frozen=True, slots=True, kw_only=True)
class MonthStatistics:
    first_day: date
    solve_count: int
    dnf_count: int
    mean_ms: int | None
    best_ms: int | None


@dataclass(frozen=True, slots=True, kw_only=True)
class StepTimes:
    mean_ms: int
    best_ms: int


@dataclass(frozen=True, slots=True, kw_only=True)
class StepStatistics:
    solve_count: int
    # In the order of the solve; empty without a solve that has steps.
    steps: list[StepTimes]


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
        calculator = MetricCalculator()
        times_ms: list[int] = []
        # Newest first, as the calculator counts them.
        solved_at: defaultdict[UUID, list[datetime]] = defaultdict(list)
        async for part in self._results.newest_times(
            user_id, session_id, limit=MAX_SOLVES_FOR_TIMES
        ):
            calculator.add(part.session_id, part.times_ms)
            times_ms += [time_ms for time_ms in part.times_ms if time_ms is not None]
            solved_at[part.session_id] += part.solved_at

        def best(result: Result | None, solves: SolveRange | None) -> BestResult | None:
            if result is None or solves is None:
                return None
            dates = solved_at[solves.session_id]
            return BestResult(
                result=result,
                session_id=solves.session_id,
                first_solved_at=dates[solves.offset + solves.count - 1],
                last_solved_at=dates[solves.offset],
            )

        return TimeStatistics(
            solve_count=calculator.solve_count,
            mean_ms=calculator.mean_ms,
            metrics=[
                MetricTimes(
                    metric=item.metric,
                    current=item.current,
                    best=best(item.best, calculator.best_range(item.metric)),
                )
                for item in calculator.results()
            ],
            distribution=distribute(times_ms),
        )

    async def get_best_solves(
        self, user_id: UserId, session_id: UUID | None, metric: Metric
    ) -> BestSolves:
        """Return the solves that the best result of a metric consists of."""
        for _ in range(MAX_BEST_READS):
            calculator = MetricCalculator([metric])
            # In parts, so that other requests are served between them: the
            # calculation itself blocks the event loop.
            async for part in self._results.newest_times(
                user_id, session_id, limit=MAX_SOLVES_FOR_TIMES
            ):
                calculator.add(part.session_id, part.times_ms)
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
            result = result_of(metric, times_ms)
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

    async def get_trend(
        self, user_id: UserId, session_id: UUID | None
    ) -> list[TrendPoint]:
        """Return the solves, oldest first, in at most ``MAX_TREND_POINTS`` points."""
        groups = await self._results.summarize_groups(
            user_id,
            session_id,
            max_groups=MAX_TREND_POINTS,
            last_times=max(METRIC_RULES[metric].solves for metric in TREND_METRICS),
        )
        return [
            TrendPoint(
                first_solved_at=group.first_solved_at,
                last_solved_at=group.last_solved_at,
                solve_count=group.solve_count,
                dnf_count=group.dnf_count,
                mean_ms=mean_ms(group.total_ms, group.solve_count - group.dnf_count),
                best_ms=group.fastest_ms,
                averages={
                    metric: result_of(
                        metric, group.last_times_ms[-METRIC_RULES[metric].solves :]
                    )
                    for metric in TREND_METRICS
                },
            )
            for group in groups
        ]

    async def get_months(
        self, user_id: UserId, session_id: UUID | None, time_zone: tzinfo
    ) -> list[MonthStatistics]:
        """Compare the months that have solves, the newest first.

        ``time_zone`` decides to which month a solve belongs.
        """
        periods = await self._results.summarize_periods(
            user_id,
            session_id,
            starts=month_starts(datetime.now(UTC), time_zone, MAX_MONTHS),
        )
        return [
            MonthStatistics(
                first_day=period.starts_at.date(),
                solve_count=period.solve_count,
                dnf_count=period.dnf_count,
                mean_ms=mean_ms(period.total_ms, period.solve_count - period.dnf_count),
                best_ms=period.fastest_ms,
            )
            for period in periods
        ]

    async def get_steps(
        self, user_id: UserId, session_id: UUID | None
    ) -> StepStatistics:
        """Compare the steps of the newest solves that were timed step by step."""
        solves = await self._results.newest_step_times(
            user_id, session_id, limit=MAX_SOLVES_WITH_STEPS
        )
        return StepStatistics(
            solve_count=len(solves),
            steps=[
                StepTimes(
                    mean_ms=mean_ms(sum(times_ms), len(times_ms)) or 0,
                    best_ms=min(times_ms),
                )
                for times_ms in zip(*solves, strict=True)
            ],
        )
