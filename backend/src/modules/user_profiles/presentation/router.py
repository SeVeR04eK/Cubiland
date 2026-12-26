from collections.abc import Awaitable, Callable
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Request, status
from fastapi.exceptions import RequestValidationError

from src.core.rate_limiting import limiter
from src.core.request_body import IMAGE_BODY, read_image
from src.modules.user_profiles.application.avatar_service import AvatarService
from src.modules.user_profiles.application.exceptions import (
    InvalidPictureError,
    PicturesUnavailableError,
    UserProfileNotFoundError,
)
from src.modules.user_profiles.application.profile_service import (
    ProfileChanges,
    UserProfileService,
)
from src.modules.user_profiles.application.settings_service import (
    SettingsChanges,
    UserSettingsService,
)
from src.modules.user_profiles.domain import (
    InvalidUsernameError,
    InvalidUserProfileError,
    UsernameAlreadyExistsError,
    UserProfile,
)
from src.modules.user_profiles.presentation.dependencies import (
    get_user_profile_service,
    get_user_settings_service,
)
from src.modules.user_profiles.presentation.schemas import (
    UpdateUserProfileRequest,
    UpdateUserSettingsRequest,
    UserProfileResponse,
    UserSettingsResponse,
)
from src.shared.domain import UserId

type CurrentUserIdDependency = Callable[..., Awaitable[UserId]]
type AvatarServiceDependency = Callable[..., Awaitable[AvatarService]]


def build_router(
    current_user_id: CurrentUserIdDependency, avatar_service: AvatarServiceDependency
) -> APIRouter:
    """Build the ``/users`` routes around the caller's authentication.

    User Profiles may not import Identity's presentation layer, so it cannot
    depend on ``get_current_user`` itself. The composition root passes in
    ``current_user_id``: a FastAPI dependency that authenticates the request
    (raising 401/403 on failure) and returns the caller's ``UserId``. Routes
    resolve the profile and the settings from that id alone and take no user
    or profile id from the client, so a caller can reach only their own.
    ``avatar_service`` comes from there too, because Media stores the pictures.
    """
    router = APIRouter(prefix="/users", tags=["users"])
    type Avatars = Annotated[AvatarService, Depends(avatar_service)]

    def answer(profile: UserProfile, avatars: AvatarService) -> UserProfileResponse:
        return UserProfileResponse.from_profile(
            profile, is_avatar_editable=avatars.is_available
        )

    @router.get("/me")
    async def get_current_user_profile(
        user_id: Annotated[UserId, Depends(current_user_id)],
        service: Annotated[UserProfileService, Depends(get_user_profile_service)],
        avatars: Avatars,
    ) -> UserProfileResponse:
        try:
            profile = await service.get_profile(user_id)
        except UserProfileNotFoundError:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND) from None
        return answer(profile, avatars)

    @router.patch("/me")
    async def update_current_user_profile(
        body: UpdateUserProfileRequest,
        user_id: Annotated[UserId, Depends(current_user_id)],
        service: Annotated[UserProfileService, Depends(get_user_profile_service)],
        avatars: Avatars,
    ) -> UserProfileResponse:
        # Only the fields the client sent become changes; the others stay
        # UNSET, which is what lets an explicit "bio": null clear the bio.
        changes = ProfileChanges(**body.model_dump(exclude_unset=True))
        try:
            profile = await service.update_profile(user_id, changes)
        except UserProfileNotFoundError:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND) from None
        except UsernameAlreadyExistsError:
            raise HTTPException(status_code=status.HTTP_409_CONFLICT) from None
        except InvalidUsernameError as error:
            raise _field_error("username", error) from None
        except InvalidUserProfileError:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_CONTENT
            ) from None
        return answer(profile, avatars)

    @router.put("/me/avatar", openapi_extra=IMAGE_BODY)
    @limiter.limit("20/hour")
    async def upload_avatar(
        request: Request,
        user_id: Annotated[UserId, Depends(current_user_id)],
        avatars: Avatars,
    ) -> UserProfileResponse:
        """Replace the picture with a JPEG, PNG or WebP image of at most 1 MB."""
        try:
            profile = await avatars.upload(user_id, await read_image(request))
        except UserProfileNotFoundError:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND) from None
        except InvalidPictureError:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_CONTENT
            ) from None
        except PicturesUnavailableError:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE
            ) from None
        return answer(profile, avatars)

    @router.delete("/me/avatar")
    async def remove_avatar(
        user_id: Annotated[UserId, Depends(current_user_id)],
        avatars: Avatars,
    ) -> UserProfileResponse:
        try:
            profile = await avatars.remove(user_id)
        except UserProfileNotFoundError:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND) from None
        return answer(profile, avatars)

    @router.get("/me/settings")
    async def get_current_user_settings(
        user_id: Annotated[UserId, Depends(current_user_id)],
        service: Annotated[UserSettingsService, Depends(get_user_settings_service)],
    ) -> UserSettingsResponse:
        settings = await service.get_settings(user_id)
        return UserSettingsResponse.model_validate(settings)

    @router.patch("/me/settings")
    async def update_current_user_settings(
        body: UpdateUserSettingsRequest,
        user_id: Annotated[UserId, Depends(current_user_id)],
        service: Annotated[UserSettingsService, Depends(get_user_settings_service)],
    ) -> UserSettingsResponse:
        # The request schema allows exactly the values the domain accepts, so
        # there is no domain error left to map.
        changes = SettingsChanges(**body.model_dump(exclude_unset=True))
        settings = await service.update_settings(user_id, changes)
        return UserSettingsResponse.model_validate(settings)

    return router


def _field_error(field: str, error: Exception) -> RequestValidationError:
    # Rendered by the central validation handler, so a rule that only the
    # domain checks still reaches the client as a field-level detail, in the
    # same shape as the request schema's own errors.
    return RequestValidationError(
        [{"type": "value_error", "loc": ("body", field), "msg": str(error)}]
    )
