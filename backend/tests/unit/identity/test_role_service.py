import asyncio

import pytest

from src.modules.identity.application.role_service import RoleService
from src.modules.identity.domain.entities.user import User
from src.modules.identity.domain.exceptions import UserNotFoundError
from src.modules.identity.domain.value_objects.email import Email
from src.modules.identity.domain.value_objects.password_hash import PasswordHash
from src.modules.identity.domain.value_objects.role import Role
from tests.unit.identity.fakes import NOW, FakeProfiles, FakeUnitOfWork, FakeUsers

USER = User.create(Email("cuber@example.test"), PasswordHash("hash"), created_at=NOW)


def test_role_is_given_and_taken_away_by_email_or_username() -> None:
    users = FakeUsers(USER)
    work = FakeUnitOfWork(users, None, FakeProfiles({"speedcuber": USER.id}))
    roles = RoleService(work)

    assert asyncio.run(roles.set_admin("Speedcuber", is_admin=True))
    assert users.roles == {Role.USER, Role.ADMIN}
    assert not asyncio.run(roles.set_admin(USER.email.value, is_admin=True))

    assert asyncio.run(roles.set_admin(USER.email.value, is_admin=False))
    assert users.roles == {Role.USER}


@pytest.mark.parametrize("identifier", ["nobody", "not a name", "@"])
def test_unknown_account_is_reported(identifier: str) -> None:
    work = FakeUnitOfWork(FakeUsers(USER), None, FakeProfiles())

    with pytest.raises(UserNotFoundError):
        asyncio.run(RoleService(work).set_admin(identifier, is_admin=True))
