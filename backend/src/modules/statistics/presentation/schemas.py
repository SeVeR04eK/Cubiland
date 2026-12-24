from datetime import datetime
from typing import Self
from uuid import UUID

from pydantic import BaseModel, Field

from src.modules.solving.domain import Penalty
from src.modules.statistics.application.statistics_service import (
    BestSolves,
    SolveOfAverage,
    StatisticsOverview,
    TimeStatistics,
    TrendPoint,
)
from src.modules.statistics.domain import Metric, MetricResult, Result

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


class MetricResponse(BaseModel):
    metric: Metric
    current: ResultResponse | None = Field(
        description="Of the newest solves; null while there are too few."
    )
    best: ResultResponse | None = Field(
        description=(
            "Of any consecutive solves of one session; null while there are too few."
        )
    )

    @classmethod
    def from_metric(cls, item: MetricResult) -> Self:
        return cls(
            metric=item.metric,
            current=ResultResponse.from_result(item.current),
            best=ResultResponse.from_result(item.best),
        )


class TimeStatisticsResponse(BaseModel):
    solve_count: int = Field(
        description="The solves these statistics cover: at most the newest 50,000."
    )
    mean_ms: int | None = Field(description=_MEAN)
    metrics: list[MetricResponse]

    @classmethod
    def from_statistics(cls, statistics: TimeStatistics) -> Self:
        return cls(
            solve_count=statistics.solve_count,
            mean_ms=statistics.mean_ms,
            metrics=[MetricResponse.from_metric(item) for item in statistics.metrics],
        )


class SolveOfAverageResponse(BaseModel):
    id: UUID
    session_id: UUID
    duration_ms: int = Field(description="The measured time, without the penalty.")
    penalty: Penalty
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


class TrendPointResponse(BaseModel):
    """One solve, or several consecutive ones in a longer history."""

    first_solved_at: datetime
    last_solved_at: datetime
    solve_count: int
    dnf_count: int
    mean_ms: int | None = Field(description=_MEAN)
    best_ms: int | None = Field(description="Null if every solve is a DNF.")

    @classmethod
    def from_point(cls, point: TrendPoint) -> Self:
        return cls(
            first_solved_at=point.first_solved_at,
            last_solved_at=point.last_solved_at,
            solve_count=point.solve_count,
            dnf_count=point.dnf_count,
            mean_ms=point.mean_ms,
            best_ms=point.best_ms,
        )


class TrendResponse(BaseModel):
    points: list[TrendPointResponse] = Field(
        description="At most 100, oldest first, each with the same number of solves; "
        "only the last can have fewer."
    )
