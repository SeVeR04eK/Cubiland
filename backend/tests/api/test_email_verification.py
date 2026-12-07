from fastapi.testclient import TestClient

from src.main import api_app
from src.modules.identity.application.exceptions import EmailDeliveryError
from src.modules.identity.domain.exceptions import (
    EmailAlreadyExistsError,
    InvalidEmailVerificationTokenError,
)
from src.modules.identity.presentation.dependencies import get_auth_service


class RegistrationAuthStub:
    async def verify_email(self, token: str) -> None:
        if token != "valid-token":
            raise InvalidEmailVerificationTokenError()

    async def register(
        self,
        email: str,
        _password: str,
        _username: str,
        _display_name: str | None,
    ):
        if email == "duplicate@example.test":
            raise EmailAlreadyExistsError()
        if email == "delivery@example.test":
            raise EmailDeliveryError("sensitive provider details")
        raise AssertionError("Unexpected registration request.")

    async def resend_verification(self, email: str) -> None:
        if email == "delivery@example.test":
            raise EmailDeliveryError("sensitive provider details")
        return None


def test_email_verification_and_registration_http_statuses() -> None:
    auth = RegistrationAuthStub()
    api_app.dependency_overrides[get_auth_service] = lambda: auth
    client = TestClient(api_app)
    try:
        verified = client.post(
            "/api/v1/auth/verify-email",
            json={"token": "valid-token"},
        )
        invalid_token = client.post(
            "/api/v1/auth/verify-email",
            json={"token": "invalid-token"},
        )
        invalid_registration = client.post(
            "/api/v1/auth/register",
            json={
                "email": "not-an-email",
                "password": "short",
                "username": "valid_name",
            },
        )
        duplicate_email = client.post(
            "/api/v1/auth/register",
            json={
                "email": "duplicate@example.test",
                "password": "valid but long passphrase",
                "username": "valid_name",
            },
        )
        delivery_failure = client.post(
            "/api/v1/auth/register",
            json={
                "email": "delivery@example.test",
                "password": "valid but long passphrase",
                "username": "valid_name",
            },
        )
        resend_delivery_failure = client.post(
            "/api/v1/auth/resend-verification",
            json={"email": "delivery@example.test"},
        )
    finally:
        client.close()
        api_app.dependency_overrides.pop(get_auth_service, None)

    assert verified.status_code == 204
    assert invalid_token.status_code == 400
    assert invalid_registration.status_code == 422
    assert duplicate_email.status_code == 409
    assert delivery_failure.status_code == 503
    assert "sensitive provider details" not in delivery_failure.text
    assert resend_delivery_failure.status_code == 503
    assert "sensitive provider details" not in resend_delivery_failure.text
