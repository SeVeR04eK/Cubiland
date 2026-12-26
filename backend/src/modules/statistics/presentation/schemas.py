from datetime import datetime
from typing import Self
from uuid import UUID

from pydantic import BaseModel, Field

from src.modules.solving.domain import Penalty
from src.modules.statistics.application.statistics_service import (
    BestResult,
    BestSolves,
    MetricTimes,
    MonthStatistics,
    SolveOfAverage,
    StatisticsOverview,
    StepStatistics,
    TimeStatistics,
    TrendPoint,
)
from src.modules.statistics.domain import Metric, Result, TimeDistribution

_MEAN = "Mean of the solves that are not a DNF; null without any."


class PersonalBestResponse(BaseModel):
    solve_id: UUID
    time_ms: int = Field(description="The time that counts, including a penalty.")
    solved_at: datetime


class StatisticsOverviewResponse(BaseModel):
    solve_count: int = Field(description="Every solve, also a DNF.")
    dnf_count: int
    total_ms: int = Field(
        description="The times of the solves that are not a DNF, added up."
    )
    personal_best: PersonalBestResponse | None = Field(
        description=(
            "The fastest solve that is not a DNF; the earliest of equally fast ones."
        )
    )
    mean_ms: int | None = Field(description=_MEAN)

    @classmethod
    def from_overview(cls, overview: StatisticsOverview) -> Self:
        best = overview.personal_best
        return cls(
            solve_count=overview.solve_count,
            dnf_count=overview.dnf_count,
            total_ms=overview.total_ms,
            personal_best=PersonalBestResponse(
                solve_id=best.solve_id, time_ms=best.time_ms, solved_at=best.solved_at
            )
            if best is not None
            else None,
            mean_ms=overview.mean_ms,
        )


class ResultResponse(BaseModel):
    is_dnf: bool
    time_ms: int | None = Field(description="Null for a DNF.")

    @classmethod
    def from_result(cls, result: Result | None) -> Self | None:
        if result is None:
            return None
        return cls(is_dnf=result.is_dnf, time_ms=result.time_ms)


class BestResultResponse(BaseModel):
    is_dnf: bool
    time_ms: int | None = Field(description="Null for a DNF.")
    session_id: UUID
    first_solved_at: datetime = Field(description="When its first solve was made.")
    last_solved_at: datetime = Field(description="When its last solve was made.")

    @classmethod
    def from_best(cls, best: BestResult | None) -> Self | None:
        if best is None:
            return None
        return cls(
            is_dnf=best.result.is_dnf,
            time_ms=best.result.time_ms,
            session_id=best.session_id,
            first_solved_at=best.first_solved_at,
            last_solved_at=best.last_solved_at,
        )


class MetricResponse(BaseModel):
    metric: Metric
    current: ResultResponse | None = Field(
        description="Of the newest solves; null while there are too few."
    )
    best: BestResultResponse | None = Field(
        description=(
            "Of any consecutive solves of one session; null while there are too few."
        )
    )

    @classmethod
    def from_metric(cls, item: MetricTimes) -> Self:
        return cls(
            metric=item.metric,
            current=ResultResponse.from_result(item.current),
            best=BestResultResponse.from_best(item.best),
        )


class TimeRangeResponse(BaseModel):
    from_ms: int
    to_ms: int | None = Field(
        description="Exclusive; null if the last range holds every slower solve."
    )
    solve_count: int


class TimeDistributionResponse(BaseModel):
    """How many solves took how long, without the DNFs."""

    step_ms: int = Field(description="The size of each range.")
    ranges: list[TimeRangeResponse] = Field(
        description="At most 10, from the fastest solve on, also those without one."
    )

    @classmethod
    def from_distribution(cls, distribution: TimeDistribution | None) -> Self | None:
        if distribution is None:
            return None
        return cls(
            step_ms=distribution.step_ms,
            ranges=[
                TimeRangeResponse(
                    from_ms=item.from_ms,
                    to_ms=item.to_ms,
                    solve_count=item.solve_count,
                )
                for item in distribution.ranges
            ],
        )


class TimeStatisticsResponse(BaseModel):
    solve_count: int = Field(
        description="The solves these statistics cover: at most the newest 50,000."
    )
    mean_ms: int | None = Field(description=_MEAN)
    metrics: list[MetricResponse]
    distribution: TimeDistributionResponse | None = Field(
        description="Null without a solve that is not a DNF."
    )

    @classmethod
    def from_statistics(cls, statistics: TimeStatistics) -> Self:
        return cls(
            solve_count=statistics.solve_count,
            mean_ms=statistics.mean_ms,
            metrics=[MetricResponse.from_metric(item) for item in statistics.metrics],
            distribution=TimeDistributionResponse.from_distribution(
                statistics.distribution
            ),
        )


class SolveOfAverageResponse(BaseModel):
    id: UUID
    session_id: UUID
    duration_ms: int = Field(description="The measured time, without the penalty.")
    penalty: Penalty
    scramble: str | None
    solved_at: datetime
    is_left_out: bool = Field(
        description="Among the fastest or slowest solves, which do not count."
    )

    @classmethod
    def from_solve(cls, item: SolveOfAverage) -> Self:
        return cls(
            id=item.solve.id,
            session_id=item.solve.session_id,
            duration_ms=item.solve.duration_ms,
            penalty=item.solve.penalty,
            scramble=item.solve.scramble,
            solved_at=item.solve.solved_at,
            is_left_out=item.is_left_out,
        )


class BestSolvesResponse(BaseModel):
    metric: Metric
    result: ResultResponse | None = Field(
        description="Null while there are too few solves."
    )
    solves: list[SolveOfAverageResponse] = Field(
        description="Consecutive solves of one session, oldest first."
    )

    @classmethod
    def from_best(cls, best: BestSolves) -> Self:
        return cls(
            metric=best.metric,
            result=ResultResponse.from_result(best.result),
            solves=[SolveOfAverageResponse.from_solve(item) for item in best.solves],
        )


_TREND_AVERAGE = (
    "The average that ends with the last solve, in its session; null while there "
    "are too few."
)


class TrendPointResponse(BaseModel):
    """One solve, or several consecutive ones in a longer history."""

    first_solved_at: datetime
    last_solved_at: datetime
    solve_count: int
    dnf_count: int
    mean_ms: int | None = Field(description=_MEAN)
    best_ms: int | None = Field(description="Null if every solve is a DNF.")
    mo3: ResultResponse | None = Field(description=_TREND_AVERAGE)
    ao5: ResultResponse | None = Field(description=_TREND_AVERAGE)
    ao12: ResultResponse | None = Field(description=_TREND_AVERAGE)
    ao25: ResultResponse | None = Field(description=_TREND_AVERAGE)
    ao50: ResultResponse | None = Field(description=_TREND_AVERAGE)
    ao100: ResultResponse | None = Field(description=_TREND_AVERAGE)

    @classmethod
    def from_point(cls, point: TrendPoint) -> Self:
        return cls(
            first_solved_at=point.first_solved_at,
            last_solved_at=point.last_solved_at,
            solve_count=point.solve_count,
            dnf_count=point.dnf_count,
            mean_ms=point.mean_ms,
            best_ms=point.best_ms,
            mo3=ResultResponse.from_result(point.averages[Metric.MO3]),
            ao5=ResultResponse.from_result(point.averages[Metric.AO5]),
            ao12=ResultResponse.from_result(point.averages[Metric.AO12]),
            ao25=ResultResponse.from_result(point.averages[Metric.AO25]),
            ao50=ResultResponse.from_result(point.averages[Metric.AO50]),
            ao100=ResultResponse.from_result(point.averages[Metric.AO100]),
        )


class TrendResponse(BaseModel):
    points: list[TrendPointResponse] = Field(
        description="At most 100, oldest first, each with the same number of solves; "
        "only the last can have fewer."
    )


class MonthResponse(BaseModel):
    month: str = Field(description="Year and month, such as 2026-12.")
    solve_count: int
    dnf_count: int
    mean_ms: int | None = Field(description=_MEAN)
    best_ms: int | None = Field(description="Null if every solve is a DNF.")

    @classmethod
    def from_month(cls, month: MonthStatistics) -> Self:
        return cls(
            month=f"{month.first_day:%Y-%m}",
            solve_count=month.solve_count,
            dnf_count=month.dnf_count,
            mean_ms=month.mean_ms,
            best_ms=month.best_ms,
        )


class MonthsResponse(BaseModel):
    months: list[MonthResponse] = Field(
        description="The months of the last ten years that have solves, newest first."
    )


class StepTimesResponse(BaseModel):
    mean_ms: int
    best_ms: int


class StepStatisticsResponse(BaseModel):
    solve_count: int = Field(
        description="At most 100: the newest solves with as many steps as the newest "
        "one that has any. DNFs are left out."
    )
    steps: list[StepTimesResponse] = Field(
        description="In the order of the solve. Empty without solves that have steps."
    )

    @classmethod
    def from_statistics(cls, statistics: StepStatistics) -> Self:
        return cls(
            solve_count=statistics.solve_count,
            steps=[
                StepTimesResponse(mean_ms=step.mean_ms, best_ms=step.best_ms)
                for step in statistics.steps
            ],
        )
