from fastapi.testclient import TestClient

from src.main import api_app
from src.modules.identity.application.exceptions import (
    PasswordResetOutboxPersistenceError,
)
from src.modules.identity.domain.exceptions import InvalidPasswordError
from src.modules.identity.presentation.dependencies import get_password_reset_service


class PasswordResetAuthStub:
    def __init__(self) -> None:
        self.requested_emails: list[str] = []

    async def request(self, email: str) -> None:
        self.requested_emails.append(email)
        if email == "existing@example.test":
            raise PasswordResetOutboxPersistenceError()

    async def reset(self, token: str, password: str) -> bool:
        if token == "valid-token":
            if password == "common-password":
                raise InvalidPasswordError()
            return True
        return False


def test_forgot_password_response_does_not_disclose_account_existence() -> None:
    auth = PasswordResetAuthStub()
    api_app.dependency_overrides[get_password_reset_service] = lambda: auth
    client = TestClient(api_app)
    try:
        existing = client.post(
            "/api/v1/auth/password/forgot",
            json={"email": "existing@example.test"},
        )
        unknown = client.post(
            "/api/v1/auth/password/forgot",
            json={"email": "unknown@example.test"},
        )
    finally:
        client.close()
        api_app.dependency_overrides.pop(get_password_reset_service, None)

    assert existing.status_code == unknown.status_code == 204
    assert existing.content == unknown.content == b""
    assert auth.requested_emails == [
        "existing@example.test",
        "unknown@example.test",
    ]


def test_reset_password_returns_generic_invalid_token_and_validates_password() -> None:
    auth = PasswordResetAuthStub()
    api_app.dependency_overrides[get_password_reset_service] = lambda: auth
    client = TestClient(api_app)
    try:
        success = client.post(
            "/api/v1/auth/password/reset",
            json={"token": "valid-token", "new_password": "a better passphrase"},
        )
        invalid_token = client.post(
            "/api/v1/auth/password/reset",
            json={"token": "invalid-token", "new_password": "a better passphrase"},
        )
        invalid_password = client.post(
            "/api/v1/auth/password/reset",
            json={"token": "valid-token", "new_password": "common-password"},
        )
    finally:
        client.close()
        api_app.dependency_overrides.pop(get_password_reset_service, None)

    assert success.status_code == 204
    assert invalid_token.status_code == 400
    assert invalid_token.json()["error"]["message"] == (
        "The request cannot be processed."
    )
    assert invalid_password.status_code == 422
