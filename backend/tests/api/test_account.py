from collections.abc import Iterator

import pytest
from fastapi.testclient import TestClient

from src.infrastructure.database.session import get_session
from src.main import api_app
from src.modules.identity.domain.exceptions import UserNotFoundError
from src.modules.identity.domain.value_objects.email import Email
from src.modules.identity.domain.value_objects.role import Role
from src.modules.identity.presentation.dependencies import (
    AuthenticatedUser,
    get_auth_service,
    get_current_user,
)
from src.shared.domain import UserId

OWNER = UserId.new()
ACCOUNT = "/api/v1/auth/account"


class SessionStub:
    async def commit(self) -> None:
        pass


class AuthStub:
    def __init__(self) -> None:
        self.emails = {OWNER: Email("owner@example.test")}

    async def get_email(self, user_id: UserId) -> Email:
        if user_id not in self.emails:
            raise UserNotFoundError
        return self.emails[user_id]


@pytest.fixture
def auth() -> AuthStub:
    return AuthStub()


@pytest.fixture
def client(auth: AuthStub) -> Iterator[TestClient]:
    overrides = api_app.dependency_overrides
    overrides[get_auth_service] = lambda: auth
    overrides[get_session] = SessionStub
    client = TestClient(api_app)
    try:
        yield client
    finally:
        client.close()
        for dependency in (get_auth_service, get_session, get_current_user):
            overrides.pop(dependency, None)


def _sign_in(user_id: UserId) -> None:
    api_app.dependency_overrides[get_current_user] = lambda: AuthenticatedUser(
        id=user_id, roles=(Role.USER,)
    )


def test_account_returns_only_the_email_of_the_caller(client: TestClient) -> None:
    _sign_in(OWNER)

    response = client.get(ACCOUNT)

    assert response.status_code == 200
    assert response.json() == {"email": "owner@example.test"}


def test_account_requires_authentication(client: TestClient) -> None:
    assert client.get(ACCOUNT).status_code == 401


def test_account_of_a_user_who_is_gone_is_not_found(client: TestClient) -> None:
    _sign_in(UserId.new())

    assert client.get(ACCOUNT).status_code == 404
