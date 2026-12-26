from datetime import UTC, datetime
from typing import Annotated

from fastapi import APIRouter, Depends, Request, status

from src.core.rate_limiting import client_ip, limiter
from src.modules.analytics.application.visit_service import Visit, VisitService
from src.modules.analytics.presentation.dependencies import get_visit_service
from src.modules.analytics.presentation.schemas import PageViewRequest

router = APIRouter(tags=["analytics"])


@router.post("/page-views", status_code=status.HTTP_204_NO_CONTENT)
@limiter.limit("60/minute")
async def count_page_view(
    request: Request,
    body: PageViewRequest,
    service: Annotated[VisitService | None, Depends(get_visit_service)],
) -> None:
    """Count an opened page. Sets no cookie and stores nothing about the visitor."""
    if service is None:
        return
    visit = Visit(
        page=body.page,
        referrer=body.referrer,
        address=client_ip(request),
        user_agent=request.headers.get("user-agent", ""),
    )
    await service.count(visit, datetime.now(UTC))
