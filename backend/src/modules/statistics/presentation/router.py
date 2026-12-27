from collections.abc import Awaitable, Callable
from typing import Annotated
from uuid import UUID
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends, Query

from src.core.schema_types import TimeZoneName
from src.modules.statistics.application.statistics_service import StatisticsService
from src.modules.statistics.domain import Metric
from src.modules.statistics.presentation.schemas import (
    BestSolvesResponse,
    MonthResponse,
    MonthsResponse,
    StatisticsOverviewResponse,
    StepStatisticsResponse,
    TimeStatisticsResponse,
    TrendPointResponse,
    TrendResponse,
)
from src.shared.domain import UserId

type CurrentUserIdDependency = Callable[..., Awaitable[UserId]]
type StatisticsServiceDependency = Callable[..., Awaitable[StatisticsService]]
type SessionId = Annotated[
    UUID | None,
    Query(description="Limits the statistics to one session. Defaults to all solves."),
]


def build_router(
    current_user_id: CurrentUserIdDependency,
    premium_user_id: CurrentUserIdDependency,
    statistics_service: StatisticsServiceDependency,
) -> APIRouter:
    """Build the statistics routes.

    The composition root passes in the authentication, as for Solving, also for
    what only users with Premium may see, and the
    service, because only it may connect Statistics to the solves it reads.
    Statistics of a session that the user does not have are empty, like its
    solve history.
    """
    router = APIRouter(prefix="/statistics", tags=["statistics"])

    @router.get("/overview")
    async def get_overview(
        user_id: Annotated[UserId, Depends(current_user_id)],
        service: Annotated[StatisticsService, Depends(statistics_service)],
        session_id: SessionId = None,
    ) -> StatisticsOverviewResponse:
        return StatisticsOverviewResponse.from_overview(
            await service.get_overview(user_id, session_id)
        )

    @router.get("/times")
    async def get_times(
        user_id: Annotated[UserId, Depends(current_user_id)],
        service: Annotated[StatisticsService, Depends(statistics_service)],
        session_id: SessionId = None,
    ) -> TimeStatisticsResponse:
        return TimeStatisticsResponse.from_statistics(
            await service.get_times(user_id, session_id)
        )

    @router.get("/times/{metric}/best")
    async def get_best_solves(
        metric: Metric,
        user_id: Annotated[UserId, Depends(current_user_id)],
        service: Annotated[StatisticsService, Depends(statistics_service)],
        session_id: SessionId = None,
    ) -> BestSolvesResponse:
        """Return the solves of the best result of a metric."""
        return BestSolvesResponse.from_best(
            await service.get_best_solves(user_id, session_id, metric)
        )

    @router.get("/trends")
    async def get_trends(
        user_id: Annotated[UserId, Depends(current_user_id)],
        service: Annotated[StatisticsService, Depends(statistics_service)],
        session_id: SessionId = None,
    ) -> TrendResponse:
        points = await service.get_trend(user_id, session_id)
        return TrendResponse(
            points=[TrendPointResponse.from_point(point) for point in points]
        )

    @router.get("/months")
    async def get_months(
        time_zone: Annotated[
            TimeZoneName,
            Query(
                description=(
                    "IANA name of the user's time zone, such as Europe/London. "
                    "It decides when a month begins."
                )
            ),
        ],
        user_id: Annotated[UserId, Depends(premium_user_id)],
        service: Annotated[StatisticsService, Depends(statistics_service)],
        session_id: SessionId = None,
    ) -> MonthsResponse:
        """The long-term trend, which belongs to Premium."""
        months = await service.get_months(user_id, session_id, ZoneInfo(time_zone))
        return MonthsResponse(
            months=[MonthResponse.from_month(month) for month in months]
        )

    @router.get("/steps")
    async def get_steps(
        user_id: Annotated[UserId, Depends(current_user_id)],
        service: Annotated[StatisticsService, Depends(statistics_service)],
        session_id: SessionId = None,
    ) -> StepStatisticsResponse:
        return StepStatisticsResponse.from_statistics(
            await service.get_steps(user_id, session_id)
        )

    return router
