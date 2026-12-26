from collections.abc import AsyncIterator, Iterator
from contextlib import asynccontextmanager
from datetime import UTC, datetime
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
from src.modules.user_profiles.application.profile_service import UserProfileService
from src.modules.user_profiles.domain import (
    Username,
    UsernameAlreadyExistsError,
    UserProfile,
)
from src.modules.user_profiles.presentation.dependencies import (
    get_user_profile_service,
)
from src.shared.domain import UserId

OWNER = UserId.new()
OTHER_USER = UserId.new()
WITHOUT_PROFILE = UserId.new()
CREATED_AT = datetime(2026, 1, 1, tzinfo=UTC)
ME = "/api/v1/users/me"


class InMemoryProfiles:
    def __init__(self, *profiles: UserProfile) -> None:
        self.by_user_id = {profile.user_id: profile for profile in profiles}

    async def get_by_user_id(self, user_id: UserId) -> UserProfile | None:
        return self.by_user_id.get(user_id)

    async def get_by_user_id_for_update(self, user_id: UserId) -> UserProfile | None:
        return self.by_user_id.get(user_id)

    async def update(self, profile: UserProfile) -> None:
        # Stands in for the database's unique username constraint.
        if any(
            other.username == profile.username and other.user_id != profile.user_id
            for other in self.by_user_id.values()
        ):
            raise UsernameAlreadyExistsError()


class InMemoryUnitOfWork:
    def __init__(self, profiles: InMemoryProfiles) -> None:
        self.profiles = profiles

    @asynccontextmanager
    async def transaction(self) -> AsyncIterator[InMemoryUnitOfWork]:
        yield self


def _profile(user_id: UserId, username: str) -> UserProfile:
    return UserProfile.create(
        user_id,
        Username(username),
        "Player One",
        bio="Sub-20 CFOP solver",
        created_at=CREATED_AT,
    )


@pytest.fixture
def profiles() -> InMemoryProfiles:
    return InMemoryProfiles(
        _profile(OWNER, "player_one"),
        _profile(OTHER_USER, "taken_name"),
    )


def _client(profiles: InMemoryProfiles, user_id: UserId | None) -> Iterator[TestClient]:
    """Client with an in-memory profile store, authenticated as ``user_id``.

    With ``user_id=None`` the real ``get_current_user`` runs, so requests go
    through Identity's actual bearer-token checks.
    """
    if user_id is not None:
        api_app.dependency_overrides[get_current_user] = lambda: AuthenticatedUser(
            id=user_id, roles=(Role.USER,), session_id=uuid4()
        )
    api_app.dependency_overrides[get_user_profile_service] = lambda: UserProfileService(
        InMemoryUnitOfWork(profiles)
    )
    limiter.reset()
    client = TestClient(api_app)
    try:
        yield client
    finally:
        client.close()
        limiter.reset()
        api_app.dependency_overrides.pop(get_current_user, None)
        api_app.dependency_overrides.pop(get_user_profile_service, None)


@pytest.fixture(autouse=True)
def without_picture_storage(monkeypatch: pytest.MonkeyPatch) -> None:
    """The answers must not depend on what the developer has in ``.env``."""
    monkeypatch.setattr("src.composition.media.object_storage", lambda: None)


@pytest.fixture
def client(profiles: InMemoryProfiles) -> Iterator[TestClient]:
    yield from _client(profiles, OWNER)


@pytest.fixture
def anonymous_client(profiles: InMemoryProfiles) -> Iterator[TestClient]:
    yield from _client(profiles, None)


@pytest.fixture
def client_without_profile(profiles: InMemoryProfiles) -> Iterator[TestClient]:
    yield from _client(profiles, WITHOUT_PROFILE)


def _snapshot(profile: UserProfile) -> tuple[object, ...]:
    return (
        profile.username,
        profile.display_name,
        profile.bio,
        profile.updated_at,
    )


def test_get_me_returns_the_authenticated_users_profile(client: TestClient) -> None:
    response = client.get(ME)

    assert response.status_code == 200
    assert response.json() == {
        "id": str(OWNER.value),
        "username": "player_one",
        "display_name": "Player One",
        "avatar_media_id": None,
        "is_avatar_editable": False,
        "bio": "Sub-20 CFOP solver",
        "is_public": False,
        "is_hidden": False,
        "created_at": "2026-01-01T00:00:00Z",
        "updated_at": "2026-01-01T00:00:00Z",
    }


def test_get_me_returns_404_when_the_account_has_no_profile(
    client_without_profile: TestClient,
) -> None:
    response = client_without_profile.get(ME)

    assert response.status_code == 404
    assert response.json()["error"]["code"] == "NOT_FOUND"


@pytest.mark.parametrize("method", ["GET", "PATCH"])
@pytest.mark.parametrize(
    "headers",
    [{}, {"Authorization": "Bearer not-a-valid-token"}],
    ids=["missing-token", "invalid-token"],
)
def test_profile_endpoints_require_authentication(
    anonymous_client: TestClient,
    profiles: InMemoryProfiles,
    method: str,
    headers: dict[str, str],
) -> None:
    before = _snapshot(profiles.by_user_id[OWNER])

    response = anonymous_client.request(
        method,
        ME,
        headers=headers,
        json={"display_name": "Hijacked"} if method == "PATCH" else None,
    )

    assert response.status_code == 401
    assert response.json() == {
        "error": {
            "code": "UNAUTHORIZED",
            "message": "Authentication is missing or invalid.",
            "details": [],
        }
    }
    assert _snapshot(profiles.by_user_id[OWNER]) == before


def test_patch_me_changes_only_the_supplied_fields(
    client: TestClient,
    profiles: InMemoryProfiles,
) -> None:
    other_before = _snapshot(profiles.by_user_id[OTHER_USER])

    response = client.patch(ME, json={"display_name": "Speedy"})

    assert response.status_code == 200
    body = response.json()
    assert body["display_name"] == "Speedy"
    assert body["username"] == "player_one"
    assert body["bio"] == "Sub-20 CFOP solver"
    assert body["avatar_media_id"] is None
    assert body["created_at"] == "2026-01-01T00:00:00Z"
    assert body["updated_at"] > body["created_at"]
    assert client.get(ME).json() == body
    # Only the caller's profile is touched.
    assert _snapshot(profiles.by_user_id[OTHER_USER]) == other_before


def test_patch_me_sets_and_clears_the_bio(client: TestClient) -> None:
    updated = client.patch(ME, json={"bio": "Learning F2L"})
    cleared = client.patch(ME, json={"bio": None})

    assert updated.status_code == 200
    assert updated.json()["bio"] == "Learning F2L"
    assert cleared.status_code == 200
    assert cleared.json()["bio"] is None
    assert cleared.json()["display_name"] == "Player One"


def test_patch_me_normalizes_the_new_username(client: TestClient) -> None:
    response = client.patch(ME, json={"username": " New_Name "})

    assert response.status_code == 200
    assert response.json()["username"] == "new_name"


def test_patch_me_checks_username_length_after_trimming(client: TestClient) -> None:
    longest = "player_" + "x" * 23

    response = client.patch(ME, json={"username": f" {longest} "})

    assert len(longest) == 30
    assert response.status_code == 200
    assert response.json()["username"] == longest


def test_patch_me_with_no_fields_changes_nothing(client: TestClient) -> None:
    before = client.get(ME).json()

    response = client.patch(ME, json={})

    assert response.status_code == 200
    assert response.json() == before


@pytest.mark.parametrize(
    ("payload", "field"),
    [
        ({"username": None}, "username"),
        ({"display_name": None}, "display_name"),
        ({"display_name": ""}, "display_name"),
        ({"display_name": "x" * 31}, "display_name"),
        ({"bio": "x" * 501}, "bio"),
        ({"username": "ab"}, "username"),
        ({"username": "x" * 31}, "username"),
        # Too short once trimmed, so the schema rejects it before the domain.
        ({"username": "  ab  "}, "username"),
        ({"username": 12345}, "username"),
        ({"email": "new-address@example.test"}, "email"),
        (
            {"avatar_media_id": "8f14e45f-ceea-467a-9575-6e1b3f6d3c4d"},
            "avatar_media_id",
        ),
    ],
)
def test_patch_me_rejects_invalid_input_with_field_details(
    client: TestClient,
    profiles: InMemoryProfiles,
    payload: dict[str, object],
    field: str,
) -> None:
    before = _snapshot(profiles.by_user_id[OWNER])

    response = client.patch(ME, json=payload)

    assert response.status_code == 422
    error = response.json()["error"]
    assert error["code"] == "VALIDATION_ERROR"
    assert [detail["field"] for detail in error["details"]] == [field]
    assert _snapshot(profiles.by_user_id[OWNER]) == before


def test_patch_me_accepts_a_display_name_of_30_characters(
    client: TestClient,
) -> None:
    # Characters, not bytes.
    name = "ñ" * 30

    response = client.patch(ME, json={"display_name": name})

    assert response.status_code == 200
    assert response.json()["display_name"] == name


def test_patch_me_reports_the_domain_username_rule_as_a_field_error(
    client: TestClient,
    profiles: InMemoryProfiles,
) -> None:
    response = client.patch(ME, json={"username": "no spaces!"})

    assert response.status_code == 422
    assert response.json()["error"]["details"] == [
        {
            "field": "username",
            "message": (
                "Username must contain 3 to 30 ASCII letters, digits, or underscores."
            ),
        }
    ]
    assert profiles.by_user_id[OWNER].username == Username("player_one")


def test_patch_me_rejects_values_only_the_domain_checks(client: TestClient) -> None:
    response = client.patch(ME, json={"display_name": "nul\u0000name"})

    assert response.status_code == 422
    assert response.json()["error"]["code"] == "VALIDATION_ERROR"


def test_patch_me_rejects_a_non_object_body(client: TestClient) -> None:
    response = client.patch(ME, json=["display_name", "Speedy"])

    assert response.status_code == 422


def test_patch_me_returns_409_when_the_username_is_taken(client: TestClient) -> None:
    response = client.patch(ME, json={"username": "Taken_Name"})

    assert response.status_code == 409
    assert response.json()["error"]["code"] == "CONFLICT"


def test_patch_me_returns_404_when_the_account_has_no_profile(
    client_without_profile: TestClient,
) -> None:
    response = client_without_profile.patch(ME, json={"bio": "Hello"})

    assert response.status_code == 404


def test_openapi_documents_the_profile_contract() -> None:
    schema = api_app.openapi()
    operations = schema["paths"][ME]
    request = schema["components"]["schemas"]["UpdateUserProfileRequest"]

    assert {"get", "patch"} <= operations.keys()
    assert all(operation["tags"] == ["users"] for operation in operations.values())
    assert request["additionalProperties"] is False
    # Null is rejected for these three, so the contract must not advertise it.
    assert request["properties"]["username"]["type"] == "string"
    assert request["properties"]["display_name"]["type"] == "string"
    assert request["properties"]["is_public"]["type"] == "boolean"
    assert {"type": "null"} in request["properties"]["bio"]["anyOf"]
    assert set(schema["components"]["schemas"]["UserProfileResponse"]["required"]) == {
        "id",
        "username",
        "display_name",
        "avatar_media_id",
        "is_avatar_editable",
        "bio",
        "is_public",
        "is_hidden",
        "created_at",
        "updated_at",
    }
