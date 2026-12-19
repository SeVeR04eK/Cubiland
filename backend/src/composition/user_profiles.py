"""HTTP wiring for the User Profiles module.

User Profiles' routes need the authenticated caller, and only Identity can
establish who that is. User Profiles may not import Identity's presentation
layer, so its router takes the authentication dependency as an argument, and
this module, which may know both sides, supplies it.
"""

from typing import Annotated

from fastapi import APIRouter, Depends

from src.modules.identity.domain.value_objects.user_id import UserId
from src.modules.identity.presentation.dependencies import (
    AuthenticatedUser,
    get_current_user,
)
from src.modules.user_profiles.presentation.router import build_router


async def current_user_id(
    user: Annotated[AuthenticatedUser, Depends(get_current_user)],
) -> UserId:
    """Authenticate the request with Identity and return only the caller's id."""
    return user.id


def build_user_profiles_router() -> APIRouter:
    return build_router(current_user_id)
