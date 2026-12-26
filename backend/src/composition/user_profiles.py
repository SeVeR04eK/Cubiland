"""HTTP wiring for the User Profiles module.

User Profiles' routes need the authenticated caller, and only Identity can
establish who that is. User Profiles may not import Identity's presentation
layer, so its router takes the authentication dependency as an argument, and
this module, which may know both sides, supplies it.
"""

from typing import Annotated

from fastapi import APIRouter, Depends

from src.modules.identity.domain.value_objects.role import Role
from src.modules.identity.presentation.dependencies import (
    AuthenticatedUser,
    get_current_user,
    require_role,
)
from src.modules.user_profiles.presentation.router import build_router
from src.shared.domain import UserId


async def current_user_id(
    user: Annotated[AuthenticatedUser, Depends(get_current_user)],
) -> UserId:
    """Authenticate the request with Identity and return only the caller's id."""
    return user.id


async def admin_id(
    user: Annotated[AuthenticatedUser, Depends(require_role(Role.ADMIN))],
) -> UserId:
    """The same, for what only administrators may do."""
    return user.id


def build_user_profiles_router() -> APIRouter:
    return build_router(current_user_id)
