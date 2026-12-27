"""Request validation and authentication of the solve endpoints.

What the endpoints do is tested against PostgreSQL in tests/integration/solving.
"""

from collections.abc import Iterator
from typing import Any
from unittest.mock import AsyncMock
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
from src.modules.solving.application.import_service import SolveImportService
from src.modules.solving.application.session_service import SolveSessionService
from src.modules.solving.application.solve_service import SolveService
from src.modules.solving.presentation.dependencies import (
    get_solve_import_service,
    get_solve_service,
    get_solve_session_service,
)
from src.shared.domain import UserId

SOLVES = "/api/v1/solves"
SESSIONS = "/api/v1/solve-sessions"
VALID_SOLVE = {"duration_ms": 12_500, "solved_at": "2026-12-22T12:00:00Z"}


@pytest.fixture
def anonymous_client() -> Iterator[TestClient]:
    # Without return values, so a test fails if a request reaches a service.
    api_app.dependency_overrides[get_solve_service] = lambda: AsyncMock(SolveService)
    api_app.dependency_overrides[get_solve_session_service] = lambda: AsyncMock(
        SolveSessionService
    )
    api_app.dependency_overrides[get_solve_import_service] = lambda: AsyncMock(
        SolveImportService
    )
    limiter.reset()
    with_client = TestClient(api_app, raise_server_exceptions=False)
    try:
        yield with_client
    finally:
        with_client.close()
        limiter.reset()
        api_app.dependency_overrides.clear()


@pytest.fixture
def client(anonymous_client: TestClient) -> TestClient:
    api_app.dependency_overrides[get_current_user] = lambda: AuthenticatedUser(
        id=UserId.new(), roles=(Role.USER,), session_id=uuid4()
    )
    return anonymous_client


@pytest.mark.parametrize(
    ("method", "path"),
    [
        ("GET", SOLVES),
        ("POST", SOLVES),
        ("POST", f"{SOLVES}/import"),
        ("GET", f"{SOLVES}/{uuid4()}"),
        ("PATCH", f"{SOLVES}/{uuid4()}"),
        ("DELETE", f"{SOLVES}/{uuid4()}"),
        ("GET", SESSIONS),
        ("POST", SESSIONS),
        ("PATCH", f"{SESSIONS}/{uuid4()}"),
        ("DELETE", f"{SESSIONS}/{uuid4()}"),
        ("PATCH", "/api/v1/solve-session-folders"),
    ],
)
def test_every_endpoint_needs_a_signed_in_user(
    anonymous_client: TestClient, method: str, path: str
) -> None:
    assert anonymous_client.request(method, path).status_code == 401


@pytest.mark.parametrize(
    ("field", "value"),
    [
        ("duration_ms", -1),
        ("duration_ms", 86_400_001),
        ("duration_ms", 12.5),
        ("duration_ms", "12500"),
        ("duration_ms", True),
        ("duration_ms", None),
        ("penalty", "PLUS_FOUR"),
        ("penalty", None),
        ("scramble", " "),
        ("scramble", "R" * 501),
        ("step_ends_ms", []),
        ("step_ends_ms", list(range(10))),
        ("note", "x" * 1_001),
        ("reconstruction", "R" * 2_001),
        ("solved_at", "2026-12-22T12:00:00"),
        ("solved_at", "0001-01-01T00:00:00+14:00"),
        ("id", "00000000-0000-1000-8000-000000000000"),
        ("session_id", "latest"),
        ("time", 12_500),
    ],
)
def test_save_reports_the_invalid_field(
    client: TestClient, field: str, value: Any
) -> None:
    response = client.post(SOLVES, json=VALID_SOLVE | {field: value})

    assert response.status_code == 422
    assert {item["field"] for item in response.json()["error"]["details"]} == {field}


@pytest.mark.parametrize(
    "body",
    [
        {"penalty": None},
        {"penalty": "LATE"},
        {"penalty": "DNF", "duration_ms": 1},
        {"note": " "},
        {"note": "x" * 1_001},
        {"reconstruction": "R" * 2_001},
        {"note": "Slow", "scramble": "R U"},
    ],
)
def test_update_rejects_invalid_and_measured_values(
    client: TestClient, body: dict[str, Any]
) -> None:
    response = client.patch(f"{SOLVES}/{uuid4()}", json=body)

    assert response.status_code == 422
    assert response.json()["error"]["details"][0]["field"] == list(body)[-1]


@pytest.mark.parametrize(
    ("changes", "field"),
    [
        ({"session_id": None}, "session_id"),
        ({"solves": []}, "solves"),
        ({"solves": [VALID_SOLVE] * 1_001}, "solves"),
        ({"solves": [VALID_SOLVE, VALID_SOLVE | {"duration_ms": -1}]}, "duration_ms"),
        ({"solves": [VALID_SOLVE | {"scramble": ""}]}, "scramble"),
        ({"solves": [VALID_SOLVE | {"id": str(uuid4())}]}, "id"),
    ],
)
def test_import_reports_the_invalid_field(
    client: TestClient, changes: dict[str, Any], field: str
) -> None:
    body = {"session_id": str(uuid4()), "solves": [VALID_SOLVE]} | changes

    response = client.post(f"{SOLVES}/import", json=body)

    assert response.status_code == 422
    assert response.json()["error"]["details"][0]["field"].endswith(field)


@pytest.mark.parametrize(
    ("query", "field"),
    [
        ({"limit": 0}, "limit"),
        ({"limit": 1_001}, "limit"),
        ({"offset": -1}, "offset"),
        ({"offset": 2**63}, "offset"),
        ({"sort_by": "penalty"}, "sort_by"),
        ({"sort_order": "up"}, "sort_order"),
        ({"from": "yesterday"}, "from"),
        ({"from": "2026-12-22T12:00:00"}, "from"),
        ({"from": "2026-12-22T12:00:00Z", "to": "2026-12-22T11:59:59Z"}, "to"),
    ],
)
def test_history_reports_the_invalid_filter(
    client: TestClient, query: dict[str, Any], field: str
) -> None:
    response = client.get(SOLVES, params=query)

    assert response.status_code == 422
    assert response.json()["error"]["details"][0]["field"] == field


def test_new_session_needs_a_name(client: TestClient) -> None:
    response = client.post(SESSIONS, json={})

    assert response.status_code == 422
    assert response.json()["error"]["details"][0]["field"] == "name"


@pytest.mark.parametrize("name", ["", " ", "x" * 51])
def test_session_and_folder_need_valid_names(client: TestClient, name: str) -> None:
    path = f"{SESSIONS}/{uuid4()}"
    for response, field in (
        (client.post(SESSIONS, json={"name": name}), "name"),
        (client.post(SESSIONS, json={"name": "Big", "puzzle": "CUBE_9"}), "puzzle"),
        (client.patch(path, json={"name": name}), "name"),
        (client.patch(path, json={"folder": name}), "folder"),
    ):
        assert response.status_code == 422
        assert response.json()["error"]["details"][0]["field"] == field


def test_session_cannot_lose_its_name(client: TestClient) -> None:
    response = client.patch(f"{SESSIONS}/{uuid4()}", json={"name": None})

    assert response.status_code == 422
    assert response.json()["error"]["details"][0]["field"] == "name"


@pytest.mark.parametrize(
    ("body", "field"),
    [
        ({"folder": "Old"}, "to_folder"),
        ({"folder": "Old", "to_folder": " "}, "to_folder"),
        ({"to_folder": None}, "folder"),
    ],
)
def test_moving_a_folder_needs_both_names(
    client: TestClient, body: dict[str, Any], field: str
) -> None:
    response = client.patch("/api/v1/solve-session-folders", json=body)

    assert response.status_code == 422
    assert response.json()["error"]["details"][0]["field"] == field
