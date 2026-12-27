"""The authenticated caller, for the routes of all modules.

Only Identity can establish who that is, and other modules may not import its
presentation layer. So their routers take the authentication dependency as an
argument, and this module, which may know both sides, supplies it.
"""

from typing import Annotated

from fastapi import Depends

from src.modules.identity.domain.value_objects.role import Role
from src.modules.identity.presentation.dependencies import (
    AuthenticatedUser,
    get_current_user,
    get_optional_user,
    require_role,
)
from src.shared.domain import UserId


async def current_user_id(
    user: Annotated[AuthenticatedUser, Depends(get_current_user)],
) -> UserId:
    """Authenticate the request with Identity and return only the caller's id."""
    return user.id


async def viewer_id(
    user: Annotated[AuthenticatedUser | None, Depends(get_optional_user)],
) -> UserId | None:
    """The same, or None for a visitor."""
    return user.id if user else None


async def admin_id(
    user: Annotated[AuthenticatedUser, Depends(require_role(Role.ADMIN))],
) -> UserId:
    """The same, for what only administrators may do."""
    return user.id
