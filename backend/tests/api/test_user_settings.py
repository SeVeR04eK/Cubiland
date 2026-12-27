from collections.abc import AsyncIterator, Iterator
from contextlib import asynccontextmanager
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient

from src.core.rate_limiting import limiter
from src.main import api_app
from src.modules.identity.domain.value_objects.role import Role
from src.modules.identity.presentation.dependencies import (
    AuthenticatedUser,
    get_current_user,
)
from src.modules.user_profiles.application.settings_service import UserSettingsService
from src.modules.user_profiles.domain import UserSettings
from src.modules.user_profiles.presentation.dependencies import (
    get_user_settings_service,
)
from src.shared.domain import UserId

OWNER = UserId.new()
SETTINGS = "/api/v1/users/me/settings"
DEFAULTS = {
    "inspection": "OFF",
    "inspection_alerts": True,
    "inspection_countdown": True,
    "time_penalties": "INSPECTION_AND_MANUAL",
    "hold_duration_ms": 300,
    "stop_trigger": "ANY_KEY",
    "timed_steps": "OFF",
    "time_precision": "CENTISECONDS",
    "auto_save_solves": True,
    "theme": "DEVICE",
    "language": None,
    "starting_point": None,
}


class InMemorySettings:
    def __init__(self) -> None:
        self.by_user_id: dict[UserId, UserSettings] = {}

    async def get(self, user_id: UserId) -> UserSettings | None:
        return self.by_user_id.get(user_id)

    async def get_or_add_for_update(self, settings: UserSettings) -> UserSettings:
        return self.by_user_id.setdefault(settings.user_id, settings)

    async def update(self, settings: UserSettings) -> None:
        self.by_user_id[settings.user_id] = settings


class InMemoryUnitOfWork:
    def __init__(self, settings: InMemorySettings) -> None:
        self.settings = settings

    @asynccontextmanager
    async def transaction(self) -> AsyncIterator[InMemoryUnitOfWork]:
        yield self


@pytest.fixture
def settings() -> InMemorySettings:
    return InMemorySettings()


@pytest.fixture
def anonymous_client(settings: InMemorySettings) -> Iterator[TestClient]:
    """Client without an override of Identity's bearer-token checks."""
    api_app.dependency_overrides[get_user_settings_service] = lambda: (
        UserSettingsService(InMemoryUnitOfWork(settings))
    )
    limiter.reset()
    client = TestClient(api_app)
    try:
        yield client
    finally:
        client.close()
        limiter.reset()
        api_app.dependency_overrides.pop(get_current_user, None)
        api_app.dependency_overrides.pop(get_user_settings_service, None)


@pytest.fixture
def client(anonymous_client: TestClient) -> TestClient:
    api_app.dependency_overrides[get_current_user] = lambda: AuthenticatedUser(
        id=OWNER, roles=(Role.USER,), session_id=uuid4()
    )
    return anonymous_client


def test_settings_start_with_the_defaults(client: TestClient) -> None:
    response = client.get(SETTINGS)

    assert response.status_code == 200
    assert response.json() == DEFAULTS


@pytest.mark.parametrize(
    "change",
    [
        {"inspection": "15S"},
        {"inspection": "17S"},
        {"inspection_alerts": False},
        {"inspection_countdown": False},
        {"time_penalties": "MANUAL"},
        {"hold_duration_ms": 0},
        {"hold_duration_ms": 550},
        {"stop_trigger": "SPACE"},
        {"timed_steps": "CROSS_F2L_LL"},
        {"timed_steps": "CROSS_F2L_OLL_PLL"},
        {"time_precision": "SECONDS"},
        {"time_precision": "MILLISECONDS"},
        {"auto_save_solves": False},
        {"theme": "LIGHT"},
        {"theme": "DARK"},
        {"language": "en"},
        {"starting_point": "CANNOT_SOLVE"},
        {"starting_point": "SKIPPED"},
        {},
    ],
    ids=str,
)
def test_patch_changes_only_the_supplied_settings(
    client: TestClient, change: dict[str, object]
) -> None:
    response = client.patch(SETTINGS, json=change)

    assert response.status_code == 200
    assert response.json() == DEFAULTS | change
    assert client.get(SETTINGS).json() == DEFAULTS | change


@pytest.mark.parametrize(
    ("payload", "field"),
    [
        *(({name: None}, name) for name in DEFAULTS),
        ({"inspection": "20S"}, "inspection"),
        ({"inspection": "off"}, "inspection"),
        ({"inspection_alerts": "yes"}, "inspection_alerts"),
        ({"inspection_countdown": 1}, "inspection_countdown"),
        ({"auto_save_solves": 0}, "auto_save_solves"),
        ({"time_penalties": "NONE"}, "time_penalties"),
        ({"hold_duration_ms": 301}, "hold_duration_ms"),
        ({"hold_duration_ms": -1}, "hold_duration_ms"),
        ({"hold_duration_ms": "300"}, "hold_duration_ms"),
        ({"hold_duration_ms": False}, "hold_duration_ms"),
        ({"stop_trigger": "TOUCH"}, "stop_trigger"),
        ({"timed_steps": 4}, "timed_steps"),
        ({"time_precision": 0.01}, "time_precision"),
        ({"starting_point": "TEN_SECONDS"}, "starting_point"),
        ({"theme": "BLACK"}, "theme"),
        ({"language": "xx"}, "language"),
        ({"language": None}, "language"),
        ({"timer_sound": True}, "timer_sound"),
    ],
    ids=str,
)
def test_patch_rejects_invalid_input_with_field_details(
    client: TestClient,
    settings: InMemorySettings,
    payload: dict[str, object],
    field: str,
) -> None:
    response = client.patch(SETTINGS, json=payload)

    assert response.status_code == 422
    error = response.json()["error"]
    assert error["code"] == "VALIDATION_ERROR"
    assert [detail["field"] for detail in error["details"]] == [field]
    assert settings.by_user_id == {}


@pytest.mark.parametrize("method", ["GET", "PATCH"])
@pytest.mark.parametrize(
    "headers",
    [{}, {"Authorization": "Bearer not-a-valid-token"}],
    ids=["missing-token", "invalid-token"],
)
def test_settings_require_authentication(
    anonymous_client: TestClient,
    settings: InMemorySettings,
    method: str,
    headers: dict[str, str],
) -> None:
    response = anonymous_client.request(
        method,
        SETTINGS,
        headers=headers,
        json={"inspection": "15S"} if method == "PATCH" else None,
    )

    assert response.status_code == 401
    assert response.json()["error"]["code"] == "UNAUTHORIZED"
    assert settings.by_user_id == {}


def test_openapi_documents_the_settings_contract() -> None:
    schema = api_app.openapi()
    schemas = schema["components"]["schemas"]
    request = schemas["UpdateUserSettingsRequest"]

    assert {"get", "patch"} == schema["paths"][SETTINGS].keys()
    assert request["additionalProperties"] is False
    assert "required" not in request
    assert set(schemas["UserSettingsResponse"]["required"]) == set(DEFAULTS)
    for name, documented in request["properties"].items():
        # Null is rejected, so the contract must not advertise it.
        assert "anyOf" not in documented and "default" not in documented, name
        assert documented["description"]
