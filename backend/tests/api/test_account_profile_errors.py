from datetime import UTC, datetime

from fastapi.testclient import TestClient

from src.core.rate_limiting import limiter
from src.main import api_app
from src.modules.identity.application.account_profiles import AccountProfile
from src.modules.identity.application.exceptions import (
    InvalidAccountProfileError,
    UsernameUnavailableError,
)
from src.modules.identity.domain.entities.user import User
from src.modules.identity.domain.value_objects.device import Device
from src.modules.identity.domain.value_objects.email import Email
from src.modules.identity.domain.value_objects.password_hash import PasswordHash
from src.modules.identity.presentation.dependencies import (
    get_auth_service,
    get_registration_service,
)

CREATED_AT = datetime(2026, 12, 1, 12, 0, tzinfo=UTC)


class ProfilePortStub:
    """Raises the errors Identity's AccountProfiles port reports."""

    async def register(
        self,
        email: str,
        _password: str,
        username: str,
        display_name: str | None,
    ):
        if username == "taken_name":
            raise UsernameUnavailableError()
        if username == "bad-name!":
            raise InvalidAccountProfileError("Invalid username.")
        user = User.create(Email(email), PasswordHash("hash"), created_at=CREATED_AT)
        return user, AccountProfile(username, display_name or username)

    async def login(self, identifier: str, _password: str, _ip: str, _device: Device):
        raise InvalidAccountProfileError("Invalid username.")


def _register(client: TestClient, username: str, display_name: str = "Player One"):
    return client.post(
        "/api/v1/auth/register",
        json={
            "email": "player@example.test",
            "password": "valid but long passphrase",
            "username": username,
            "display_name": display_name,
        },
    )


def test_profile_port_errors_keep_their_http_statuses() -> None:
    for service in (get_registration_service, get_auth_service):
        api_app.dependency_overrides[service] = lambda: ProfilePortStub()
    client = TestClient(api_app)
    limiter.reset()
    try:
        created = _register(client, "player_one")
        taken = _register(client, "taken_name")
        invalid = _register(client, "bad-name!")
        invalid_login = client.post(
            "/api/v1/auth/login",
            json={"identifier": "bad-name!", "password": "whatever"},
        )
    finally:
        limiter.reset()
        client.close()
        for service in (get_registration_service, get_auth_service):
            api_app.dependency_overrides.pop(service, None)

    assert created.status_code == 201
    body = created.json()
    assert body["username"] == "player_one"
    assert body["display_name"] == "Player One"
    assert body["email"] == "player@example.test"
    assert taken.status_code == 409
    assert invalid.status_code == 422
    assert invalid_login.status_code == 422


def test_registration_limits_the_display_name_to_30_characters() -> None:
    api_app.dependency_overrides[get_registration_service] = lambda: ProfilePortStub()
    client = TestClient(api_app)
    limiter.reset()
    try:
        longest = _register(client, "player_one", "x" * 30)
        too_long = _register(client, "player_one", "x" * 31)
    finally:
        limiter.reset()
        client.close()
        api_app.dependency_overrides.pop(get_registration_service, None)

    assert longest.status_code == 201
    assert longest.json()["display_name"] == "x" * 30
    assert too_long.status_code == 422
    details = too_long.json()["error"]["details"]
    assert [detail["field"] for detail in details] == ["display_name"]
