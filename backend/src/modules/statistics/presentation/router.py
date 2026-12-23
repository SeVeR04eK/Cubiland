from collections.abc import Awaitable, Callable
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, Query

from src.modules.statistics.application.statistics_service import StatisticsService
from src.modules.statistics.presentation.schemas import (
    StatisticsOverviewResponse,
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
    statistics_service: StatisticsServiceDependency,
) -> APIRouter:
    """Build the statistics routes.

    The composition root passes in the authentication, as for Solving, and the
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

    return router
