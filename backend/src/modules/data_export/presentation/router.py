from collections.abc import Awaitable, Callable
from typing import Annotated

from fastapi import APIRouter, Depends, Request
from fastapi.responses import StreamingResponse

from src.core.config import settings
from src.core.rate_limiting import limiter
from src.modules.data_export.application.export_service import ExportService
from src.shared.domain import UserId

type CurrentUserIdDependency = Callable[..., Awaitable[UserId]]
type ExportServiceDependency = Callable[..., Awaitable[ExportService]]


def build_router(
    current_user_id: CurrentUserIdDependency,
    export_service: ExportServiceDependency,
) -> APIRouter:
    """Build the route of the download.

    The composition root passes in the authentication and the service, because
    only it may connect the download to the data of the other modules.
    """
    router = APIRouter(prefix="/users/me", tags=["data-export"])

    @router.get(
        "/data",
        response_class=StreamingResponse,
        responses={200: {"content": {"application/json": {}}}},
    )
    @limiter.limit(settings.data_export_rate_limit)
    async def download_data(
        request: Request,
        user_id: Annotated[UserId, Depends(current_user_id)],
        service: Annotated[ExportService, Depends(export_service)],
    ) -> StreamingResponse:
        """Everything that is kept about the user, as one JSON file."""
        return StreamingResponse(
            service.export(user_id),
            media_type="application/json",
            headers={
                "Content-Disposition": 'attachment; filename="cubiland-data.json"',
                "Cache-Control": "no-store",
            },
        )

    return router
