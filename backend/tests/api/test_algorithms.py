"""Request validation and authentication of the algorithm endpoints.

What the endpoints do is tested against PostgreSQL in tests/integration/algorithms.
"""

from collections.abc import Iterator
from typing import Any
from unittest.mock import AsyncMock
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient

from src.core.rate_limiting import limiter
from src.main import api_app
from src.modules.algorithms.application.attempt_service import AttemptService
from src.modules.algorithms.application.choice_service import ChoiceService
from src.modules.algorithms.application.mark_service import MarkService
from src.modules.algorithms.presentation.dependencies import (
    get_attempt_service,
    get_choice_service,
    get_mark_service,
)
from src.modules.identity.domain.value_objects.role import Role
from src.modules.identity.presentation.dependencies import (
    AuthenticatedUser,
    get_current_user,
)
from src.shared.domain import UserId

ATTEMPTS = "/api/v1/algorithms/pll-t/attempts"
BEST_TIMES = "/api/v1/algorithms/best-times"
SLOWEST = "/api/v1/algorithms/slowest"
MARKS = "/api/v1/algorithms/marks"
MARK = "/api/v1/algorithms/pll-t/mark"
CHOICES = "/api/v1/algorithms/choices"
CHOICE = "/api/v1/algorithms/pll-t/choice"
VALID_ATTEMPT = {
    "id": str(uuid4()),
    "duration_ms": 3_340,
    "performed_at": "2026-12-25T12:00:00Z",
}


@pytest.fixture
def anonymous_client() -> Iterator[TestClient]:
    # Without return values, so a test fails if a request reaches the service.
    api_app.dependency_overrides[get_attempt_service] = lambda: AsyncMock(
        AttemptService
    )
    api_app.dependency_overrides[get_mark_service] = lambda: AsyncMock(MarkService)
    api_app.dependency_overrides[get_choice_service] = lambda: AsyncMock(ChoiceService)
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
        ("POST", ATTEMPTS),
        ("GET", ATTEMPTS),
        ("GET", BEST_TIMES),
        ("GET", SLOWEST),
        ("GET", MARKS),
        ("PUT", MARK),
        ("DELETE", MARK),
        ("GET", CHOICES),
        ("PUT", CHOICE),
        ("DELETE", CHOICE),
    ],
)
def test_every_endpoint_needs_a_signed_in_user(
    anonymous_client: TestClient, method: str, path: str
) -> None:
    assert anonymous_client.request(method, path).status_code == 401


@pytest.mark.parametrize("case_id", ["pll-q", "oll-58", "PLL-T", "f2l-42"])
@pytest.mark.parametrize("method", ["GET", "POST"])
def test_unknown_case_is_not_found(
    client: TestClient, method: str, case_id: str
) -> None:
    body = VALID_ATTEMPT if method == "POST" else None

    response = client.request(
        method, f"/api/v1/algorithms/{case_id}/attempts", json=body
    )

    assert response.status_code == 404


@pytest.mark.parametrize(
    ("field", "value"),
    [
        ("id", None),
        ("id", "00000000-0000-1000-8000-000000000000"),
        ("duration_ms", -1),
        ("duration_ms", 86_400_001),
        ("duration_ms", 12.5),
        ("duration_ms", "3340"),
        ("performed_at", "2026-12-25T12:00:00"),
        ("performed_at", "0001-01-01T00:00:00+14:00"),
        ("case_id", "pll-t"),
    ],
)
def test_save_reports_the_invalid_field(
    client: TestClient, field: str, value: Any
) -> None:
    response = client.post(ATTEMPTS, json=VALID_ATTEMPT | {field: value})

    assert response.status_code == 422
    assert {item["field"] for item in response.json()["error"]["details"]} == {field}


@pytest.mark.parametrize("method", ["PUT", "DELETE"])
def test_unknown_case_cannot_be_marked(client: TestClient, method: str) -> None:
    body = {"mark": "LEARNED"} if method == "PUT" else None

    response = client.request(method, "/api/v1/algorithms/pll-q/mark", json=body)

    assert response.status_code == 404


@pytest.mark.parametrize(
    "body", [{}, {"mark": "learned"}, {"mark": None}, {"mark": "LEARNED", "at": 1}]
)
def test_only_the_two_marks_can_be_set(client: TestClient, body: Any) -> None:
    assert client.put(MARK, json=body).status_code == 422


@pytest.mark.parametrize("method", ["PUT", "DELETE"])
def test_unknown_case_has_no_choice(client: TestClient, method: str) -> None:
    body = {"moves": "R U R'"} if method == "PUT" else None

    response = client.request(method, "/api/v1/algorithms/pll-q/choice", json=body)

    assert response.status_code == 404


@pytest.mark.parametrize("moves", [None, "", "R U Q", "R U\n", "R " * 60 + "R"])
def test_only_moves_can_be_chosen(client: TestClient, moves: Any) -> None:
    assert client.put(CHOICE, json={"moves": moves}).status_code == 422


@pytest.mark.parametrize("limit", ["0", "101", "many"])
def test_list_reports_an_invalid_limit(client: TestClient, limit: str) -> None:
    assert client.get(ATTEMPTS, params={"limit": limit}).status_code == 422
