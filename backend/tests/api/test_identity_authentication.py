from fastapi.testclient import TestClient

from src.main import api_app
from src.modules.identity.domain.exceptions import (
    InactiveUserError,
    InvalidCredentialsError,
    UnverifiedUserError,
)
from src.modules.identity.domain.value_objects.device import Device
from src.modules.identity.presentation.dependencies import get_auth_service


class LoginAuthStub:
    async def login(self, identifier: str, _password: str, _ip: str, _device: Device):
        if identifier == "inactive@example.test":
            raise InactiveUserError()
        if identifier == "unverified@example.test":
            raise UnverifiedUserError()
        raise InvalidCredentialsError()


def test_login_failures_do_not_disclose_account_state() -> None:
    api_app.dependency_overrides[get_auth_service] = lambda: LoginAuthStub()
    client = TestClient(api_app)
    try:
        responses = [
            client.post(
                "/api/v1/auth/login",
                json={"identifier": identifier, "password": "not-the-password"},
            )
            for identifier in (
                "missing@example.test",
                "inactive@example.test",
                "unverified@example.test",
            )
        ]
    finally:
        client.close()
        api_app.dependency_overrides.pop(get_auth_service, None)

    assert [response.status_code for response in responses] == [401, 401, 401]
    assert responses[0].json() == responses[1].json() == responses[2].json()
