from collections.abc import Awaitable, Callable
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Request, Response, status

from src.core.request_body import IMAGE_BODY, read_image
from src.modules.media.application.exceptions import (
    InvalidImageError,
    MediaNotFoundError,
    StorageUnavailableError,
)
from src.modules.media.application.media_service import MediaService
from src.modules.media.domain import MediaKind
from src.modules.media.presentation.schemas import LessonImageResponse
from src.shared.domain import UserId

type AdminIdDependency = Callable[..., Awaitable[UserId]]
type MediaServiceDependency = Callable[..., Awaitable[MediaService]]


def build_router(
    admin_id: AdminIdDependency, media_service: MediaServiceDependency
) -> APIRouter:
    """Build the routes around the check of the role, which the module cannot do."""
    router = APIRouter()

    @router.get("/media/{asset_id}", tags=["media"], response_class=Response)
    async def get_image(
        asset_id: UUID,
        service: Annotated[MediaService, Depends(media_service)],
    ) -> Response:
        """An uploaded image, for everyone who knows its address.

        An <img> cannot send the access token. The random id keeps others from
        finding the picture of a profile that they cannot see.
        """
        try:
            image = await service.read(asset_id)
        except MediaNotFoundError:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND) from None
        except StorageUnavailableError:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE
            ) from None
        return Response(
            image,
            media_type="image/webp",
            # An image never changes, so nobody has to ask for it twice.
            headers={"Cache-Control": "public, max-age=31536000, immutable"},
        )

    @router.post(
        "/admin/media",
        tags=["admin"],
        status_code=status.HTTP_201_CREATED,
        openapi_extra=IMAGE_BODY,
    )
    async def upload_lesson_image(
        request: Request,
        _: Annotated[UserId, Depends(admin_id)],
        service: Annotated[MediaService, Depends(media_service)],
    ) -> LessonImageResponse:
        """Store a picture for a lesson. It is deleted if no lesson shows it."""
        try:
            asset = await service.store(
                MediaKind.LESSON_IMAGE, await read_image(request)
            )
        except InvalidImageError:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_CONTENT
            ) from None
        except StorageUnavailableError:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE
            ) from None
        return LessonImageResponse(src=f"/media/{asset.id}")

    return router
