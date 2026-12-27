from collections.abc import Iterator
from datetime import UTC, datetime
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient

from src.core.rate_limiting import limiter
from src.main import api_app
from src.modules.identity.application.account_service import Account
from src.modules.identity.application.exceptions import SubscriptionNotEndedError
from src.modules.identity.domain.entities.user import User
from src.modules.identity.domain.exceptions import (
    AccountThrottleUnavailableError,
    CompromisedPasswordCheckUnavailableError,
    EmailAlreadyExistsError,
    InvalidCredentialsError,
    InvalidEmailChangeError,
    InvalidEmailError,
    InvalidPasswordError,
    LoginRateLimitExceededError,
    UserNotFoundError,
)
from src.modules.identity.domain.value_objects.email import Email
from src.modules.identity.domain.value_objects.password_hash import PasswordHash
from src.modules.identity.domain.value_objects.role import Role
from src.modules.identity.presentation.dependencies import (
    AuthenticatedUser,
    get_account_service,
    get_current_user,
)
from src.shared.domain import UserId

OWNER = UserId.new()
ACCOUNT = "/api/v1/auth/account"
CHANGE = "/api/v1/auth/password/change"
CHANGE_EMAIL = "/api/v1/auth/email/change"
DELETE = "/api/v1/auth/account/delete"
CONFIRM_EMAIL = "/api/v1/auth/email/confirm"
CREATED = datetime(2026, 11, 1, tzinfo=UTC)
CHANGED = datetime(2026, 12, 1, 18, 0, tzinfo=UTC)
PASSWORDS = {
    "current_password": "the current passphrase",
    "new_password": "another long passphrase",
}


class AccountStub:
    def __init__(self) -> None:
        self.failure: Exception | None = None
        self.changes: list[tuple[UserId | str, ...]] = []
        self.tokens: list[str] = []

    async def get_account(self, user_id: UserId) -> Account:
        if user_id != OWNER:
            raise UserNotFoundError
        user = User(
            OWNER,
            Email("owner@example.test"),
            PasswordHash("hash"),
            created_at=CREATED,
            password_changed_at=CHANGED,
        )
        return Account(user, Email("new@example.test"), None)

    async def change_password(
        self, user_id: UserId, current: str, new: str, _client_ip: str
    ) -> None:
        if self.failure is not None:
            raise self.failure
        self.changes.append((user_id, current, new))

    async def request_email_change(
        self, user_id: UserId, new_email: str, password: str, _client_ip: str
    ) -> None:
        if self.failure is not None:
            raise self.failure
        self.changes.append((user_id, new_email, password))

    async def delete_account(
        self, user_id: UserId, password: str, _client_ip: str
    ) -> None:
        if self.failure is not None:
            raise self.failure
        self.changes.append((user_id, password))

    async def confirm_email_change(self, raw_token: str) -> None:
        if self.failure is not None:
            raise self.failure
        self.tokens.append(raw_token)


@pytest.fixture
def accounts() -> AccountStub:
    return AccountStub()


@pytest.fixture
def client(accounts: AccountStub) -> Iterator[TestClient]:
    overrides = api_app.dependency_overrides
    overrides[get_account_service] = lambda: accounts
    limiter.reset()
    client = TestClient(api_app)
    try:
        yield client
    finally:
        client.close()
        limiter.reset()
        for dependency in (get_account_service, get_current_user):
            overrides.pop(dependency, None)


def _sign_in(user_id: UserId) -> None:
    api_app.dependency_overrides[get_current_user] = lambda: AuthenticatedUser(
        id=user_id, roles=(Role.USER,), session_id=uuid4()
    )


def test_account_returns_what_only_its_owner_sees(client: TestClient) -> None:
    _sign_in(OWNER)

    response = client.get(ACCOUNT)

    assert response.status_code == 200
    assert response.json() == {
        "email": "owner@example.test",
        "password_changed_at": "2026-12-01T18:00:00Z",
        "pending_email": "new@example.test",
        "is_admin": False,
        "has_password": True,
        "google_email": None,
    }


def test_account_requires_authentication(client: TestClient) -> None:
    assert client.get(ACCOUNT).status_code == 401


def test_account_of_a_user_who_is_gone_is_not_found(client: TestClient) -> None:
    _sign_in(UserId.new())

    assert client.get(ACCOUNT).status_code == 404


def test_changed_password_signs_this_browser_out(
    client: TestClient, accounts: AccountStub
) -> None:
    _sign_in(OWNER)

    response = client.post(CHANGE, json=PASSWORDS)

    assert response.status_code == 204
    assert accounts.changes == [(OWNER, *PASSWORDS.values())]
    cookies = response.headers.get_list("set-cookie")
    assert len(cookies) == 2
    assert all("Max-Age=0" in cookie for cookie in cookies)


@pytest.mark.parametrize(
    ("failure", "expected"),
    [
        (InvalidCredentialsError(), 400),
        (UserNotFoundError(), 404),
        (InvalidPasswordError(), 422),
        (LoginRateLimitExceededError(), 429),
        (AccountThrottleUnavailableError(), 503),
        (CompromisedPasswordCheckUnavailableError(), 503),
    ],
)
def test_password_that_was_not_changed_keeps_the_session(
    client: TestClient, accounts: AccountStub, failure: Exception, expected: int
) -> None:
    _sign_in(OWNER)
    accounts.failure = failure

    response = client.post(CHANGE, json=PASSWORDS)

    assert response.status_code == expected
    assert "set-cookie" not in response.headers


def test_change_of_the_password_requires_authentication(client: TestClient) -> None:
    assert client.post(CHANGE, json=PASSWORDS).status_code == 401


EMAIL_CHANGE = {
    "new_email": "new@example.test",
    "password": "the current passphrase",
}


def test_link_for_a_new_email_can_be_requested(
    client: TestClient, accounts: AccountStub
) -> None:
    assert client.post(CHANGE_EMAIL, json=EMAIL_CHANGE).status_code == 401
    _sign_in(OWNER)

    assert client.post(CHANGE_EMAIL, json=EMAIL_CHANGE).status_code == 204
    assert accounts.changes == [(OWNER, *EMAIL_CHANGE.values())]


@pytest.mark.parametrize(
    ("failure", "expected"),
    [
        (InvalidCredentialsError(), 400),
        (EmailAlreadyExistsError(), 409),
        (InvalidEmailError(), 422),
        (LoginRateLimitExceededError(), 429),
    ],
)
def test_refused_email_change_says_why(
    client: TestClient, accounts: AccountStub, failure: Exception, expected: int
) -> None:
    _sign_in(OWNER)
    accounts.failure = failure

    assert client.post(CHANGE_EMAIL, json=EMAIL_CHANGE).status_code == expected


def test_deleted_account_signs_this_browser_out(
    client: TestClient, accounts: AccountStub
) -> None:
    _sign_in(OWNER)

    response = client.post(DELETE, json={"password": "a passphrase"})

    assert response.status_code == 204
    assert accounts.changes == [(OWNER, "a passphrase")]
    # The session, its CSRF token and what Google said.
    cookies = response.headers.get_list("set-cookie")
    assert len(cookies) == 3
    assert all("Max-Age=0" in cookie for cookie in cookies)


def test_account_is_not_deleted_without_a_password_or_google(
    client: TestClient, accounts: AccountStub
) -> None:
    _sign_in(OWNER)

    assert client.post(DELETE, json={}).status_code == 400
    assert accounts.changes == []


def test_account_is_not_deleted_with_a_wrong_password(
    client: TestClient, accounts: AccountStub
) -> None:
    _sign_in(OWNER)
    accounts.failure = InvalidCredentialsError()

    response = client.post(DELETE, json={"password": "a wrong passphrase"})

    assert response.status_code == 400
    assert "set-cookie" not in response.headers


def test_account_is_not_deleted_while_its_subscription_runs(
    client: TestClient, accounts: AccountStub
) -> None:
    _sign_in(OWNER)
    accounts.failure = SubscriptionNotEndedError()

    response = client.post(DELETE, json={"password": "a correct passphrase"})

    assert response.status_code == 503
    assert "set-cookie" not in response.headers


def test_new_email_is_confirmed_without_a_session(
    client: TestClient, accounts: AccountStub
) -> None:
    body = {"token": "from-the-link"}

    assert client.post(CONFIRM_EMAIL, json=body).status_code == 204
    assert accounts.tokens == ["from-the-link"]

    accounts.failure = InvalidEmailChangeError()
    assert client.post(CONFIRM_EMAIL, json=body).status_code == 400
    accounts.failure = EmailAlreadyExistsError()
    assert client.post(CONFIRM_EMAIL, json=body).status_code == 409
