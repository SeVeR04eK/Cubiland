import structlog

from src.modules.identity.application.exceptions import InvalidAccountProfileError
from src.modules.identity.application.unit_of_work import IdentityUnitOfWork
from src.modules.identity.domain.exceptions import (
    InvalidEmailError,
    UserNotFoundError,
)
from src.modules.identity.domain.value_objects.email import Email
from src.modules.identity.domain.value_objects.role import Role
from src.shared.domain import UserId

security_logger = structlog.get_logger("security")


class RoleService:
    """Decides who is an administrator. No route offers this, only a command."""

    def __init__(self, unit_of_work: IdentityUnitOfWork) -> None:
        self._unit_of_work = unit_of_work

    async def set_admin(self, identifier: str, *, is_admin: bool) -> bool:
        """Give or take the role by email or username. False if nothing changed."""
        async with self._unit_of_work.transaction() as work:
            user_id = await _find_user_id(work, identifier)
            # Two changes for the same account wait for each other.
            if user_id is None or not await work.users.get_by_id_for_update(user_id):
                raise UserNotFoundError()
            if (Role.ADMIN in await work.users.get_roles(user_id)) is is_admin:
                return False
            if is_admin:
                await work.users.assign_role(user_id, Role.ADMIN)
            else:
                await work.users.remove_role(user_id, Role.ADMIN)
        security_logger.warning(
            "security_event_admin_role_changed",
            user_id=str(user_id.value),
            is_admin=is_admin,
        )
        return True


async def _find_user_id(work: IdentityUnitOfWork, identifier: str) -> UserId | None:
    try:
        if "@" in identifier:
            user = await work.users.get_by_email(Email(identifier))
            return user.id if user is not None else None
        username = work.profiles.normalize_username(identifier)
    except InvalidEmailError, InvalidAccountProfileError:
        return None
    return await work.profiles.find_user_id_by_username(username)
