"""Who may use the admin routes, and which content they accept.

What they do is tested in tests/unit/content_management and against PostgreSQL in
tests/integration/content_management.
"""

from collections.abc import Iterator
from typing import Any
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
from src.shared.domain import UserId

ROUTES = sorted(
    (method.upper(), path)
    for path, operations in api_app.openapi()["paths"].items()
    if path.startswith("/api/v1/admin")
    for method in operations
)
LESSONS = f"/api/v1/admin/sections/{uuid4()}/lessons"
CONTENT = {
    "version": 1,
    "objective": "Turn the right face.",
    "blocks": [{"type": "moves", "notation": "R U R'", "description": "Try it."}],
}


@pytest.fixture
def client() -> Iterator[TestClient]:
    limiter.reset()
    try:
        with TestClient(api_app) as client:
            yield client
    finally:
        limiter.reset()
        api_app.dependency_overrides.clear()


def _sign_in(*roles: Role) -> None:
    api_app.dependency_overrides[get_current_user] = lambda: AuthenticatedUser(
        id=UserId.new(), roles=roles, session_id=uuid4()
    )


def test_there_are_routes_for_the_content_and_the_visits() -> None:
    assert len(ROUTES) >= 20
    assert ("GET", "/api/v1/admin/visits") in ROUTES


@pytest.mark.parametrize(("method", "path"), ROUTES)
def test_every_route_is_for_administrators_only(
    client: TestClient, method: str, path: str
) -> None:
    address = path.replace("{", "").replace("}", "")

    assert client.request(method, address).status_code == 401
    _sign_in(Role.USER)
    assert client.request(method, address).status_code == 403


@pytest.mark.parametrize(
    "change",
    [
        {"version": 2},
        {"objective": " "},
        {"blocks": []},
        {"blocks": [{"type": "video", "src": "x"}]},
        {"blocks": [{"type": "moves", "notation": "R u8", "description": "Typo."}]},
        {"blocks": [{"type": "image", "src": "https://example.com/a.png", "alt": "A"}]},
        {"blocks": [{"type": "paragraph", "text": "a", "bold": True}]},
        {"blocks": [{"type": "list", "style": "ordered", "items": []}]},
    ],
    ids=str,
)
def test_invalid_lesson_is_rejected(client: TestClient, change: dict[str, Any]) -> None:
    _sign_in(Role.ADMIN)

    response = client.post(
        LESSONS, json={"title": "Notation", "content": CONTENT | change}
    )

    assert response.status_code == 422


@pytest.mark.parametrize("days", [0, 367, "week"])
def test_period_of_the_visits_has_limits(client: TestClient, days: object) -> None:
    _sign_in(Role.ADMIN)

    response = client.get("/api/v1/admin/visits", params={"days": days})

    assert response.status_code == 422
