from collections.abc import Awaitable, Callable
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.exceptions import RequestValidationError

from src.modules.identity.domain.value_objects.user_id import UserId
from src.modules.user_profiles.application.exceptions import UserProfileNotFoundError
from src.modules.user_profiles.application.profile_service import (
    ProfileChanges,
    UserProfileService,
)
from src.modules.user_profiles.domain import (
    InvalidUsernameError,
    InvalidUserProfileError,
    UsernameAlreadyExistsError,
)
from src.modules.user_profiles.presentation.dependencies import (
    get_user_profile_service,
)
from src.modules.user_profiles.presentation.schemas import (
    UpdateUserProfileRequest,
    UserProfileResponse,
)

type CurrentUserIdDependency = Callable[..., Awaitable[UserId]]


def build_router(current_user_id: CurrentUserIdDependency) -> APIRouter:
    """Build the ``/users`` routes around the caller's authentication.

    User Profiles may not import Identity's presentation layer, so it cannot
    depend on ``get_current_user`` itself. The composition root passes in
    ``current_user_id``: a FastAPI dependency that authenticates the request
    (raising 401/403 on failure) and returns the caller's ``UserId``. Routes
    resolve the profile from that id alone and take no user or profile id
    from the client, so a caller can reach only their own profile.
    """
    router = APIRouter(prefix="/users", tags=["users"])

    @router.get("/me")
    async def get_current_user_profile(
        user_id: Annotated[UserId, Depends(current_user_id)],
        service: Annotated[UserProfileService, Depends(get_user_profile_service)],
    ) -> UserProfileResponse:
        try:
            profile = await service.get_profile(user_id)
        except UserProfileNotFoundError:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND) from None
        return UserProfileResponse.from_profile(profile)

    @router.patch("/me")
    async def update_current_user_profile(
        body: UpdateUserProfileRequest,
        user_id: Annotated[UserId, Depends(current_user_id)],
        service: Annotated[UserProfileService, Depends(get_user_profile_service)],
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
        return UserProfileResponse.from_profile(profile)

    return router


def _field_error(field: str, error: Exception) -> RequestValidationError:
    # Rendered by the central validation handler, so a rule that only the
    # domain checks still reaches the client as a field-level detail, in the
    # same shape as the request schema's own errors.
    return RequestValidationError(
        [{"type": "value_error", "loc": ("body", field), "msg": str(error)}]
    )
