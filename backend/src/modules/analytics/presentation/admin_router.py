from collections.abc import Awaitable, Callable
from datetime import UTC, datetime, timedelta
from typing import Annotated

from fastapi import APIRouter, Depends, Query

from src.modules.analytics.application.visit_report_service import VisitReportService
from src.modules.analytics.presentation.schemas import VisitReportResponse

type VisitReportServiceDependency = Callable[..., Awaitable[VisitReportService]]


def build_admin_router(
    require_admin: Callable[..., Awaitable[object]],
    visit_reports: VisitReportServiceDependency,
) -> APIRouter:
    """Build the route with which administrators see how the site is visited.

    The composition root passes in the check of the role, because Analytics may not
    import Identity.
    """
    router = APIRouter(
        prefix="/admin", tags=["admin"], dependencies=[Depends(require_admin)]
    )

    @router.get(
        "/visits",
        description=(
            "How many people came on each of the last days, which pages they opened "
            "and from where they came. The days are those of UTC."
        ),
    )
    async def get_visits(
        service: Annotated[VisitReportService, Depends(visit_reports)],
        days: Annotated[int, Query(ge=1, le=366)] = 30,
    ) -> VisitReportResponse:
        today = datetime.now(UTC).date()
        # The visits since the last run of the hourly task are not stored yet.
        await service.save(today)
        report = await service.report(today - timedelta(days=days - 1), today)
        return VisitReportResponse.from_report(report)

    return router
