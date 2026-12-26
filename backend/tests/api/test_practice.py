"""Request validation and authentication of the practice endpoints.

What the endpoints do is tested against PostgreSQL in tests/integration/practice.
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
from src.modules.practice.application.drill_result_service import DrillResultService
from src.modules.practice.presentation.dependencies import get_drill_result_service
from src.shared.domain import UserId

RESULTS = "/api/v1/practice/results"
LATEST = f"{RESULTS}/latest"
VALID_RESULT = {
    "id": str(uuid4()),
    "drill": "NAME_THE_CASE",
    "attempt_count": 10,
    "success_count": 8,
    "average_ms": 3_000,
    "finished_at": "2026-12-25T12:00:00Z",
}


@pytest.fixture
def anonymous_client() -> Iterator[TestClient]:
    # Without return values, so a test fails if a request reaches the service.
    api_app.dependency_overrides[get_drill_result_service] = lambda: AsyncMock(
        DrillResultService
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


@pytest.mark.parametrize(("method", "path"), [("POST", RESULTS), ("GET", LATEST)])
def test_every_endpoint_needs_a_signed_in_user(
    anonymous_client: TestClient, method: str, path: str
) -> None:
    assert anonymous_client.request(method, path).status_code == 401


@pytest.mark.parametrize(
    ("field", "value"),
    [
        ("id", None),
        ("id", "00000000-0000-1000-8000-000000000000"),
        ("drill", "JUGGLING"),
        ("case_id", "cross-1"),
        ("attempt_count", 0),
        ("attempt_count", 101),
        ("attempt_count", "10"),
        ("success_count", -1),
        ("success_count", True),
        ("average_ms", -1),
        ("average_ms", 86_400_001),
        ("average_ms", 12.5),
        ("finished_at", "2026-12-25T12:00:00"),
        ("finished_at", "0001-01-01T00:00:00+14:00"),
        ("score", 8),
    ],
)
def test_save_reports_the_invalid_field(
    client: TestClient, field: str, value: Any
) -> None:
    response = client.post(RESULTS, json=VALID_RESULT | {field: value})

    assert response.status_code == 422
    assert {item["field"] for item in response.json()["error"]["details"]} == {field}
