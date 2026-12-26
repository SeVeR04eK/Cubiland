"""Validation and authentication of the statistics endpoints.

What they calculate is tested against PostgreSQL in tests/integration/statistics.
"""

from collections.abc import Iterator
from unittest.mock import AsyncMock
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient

from src.composition.statistics import get_statistics_service
from src.core.rate_limiting import limiter
from src.main import api_app
from src.modules.identity.domain.value_objects.role import Role
from src.modules.identity.presentation.dependencies import (
    AuthenticatedUser,
    get_current_user,
)
from src.modules.statistics.application.statistics_service import StatisticsService
from src.shared.domain import UserId

PATHS = [
    f"/api/v1/statistics/{name}"
    for name in ("overview", "times", "times/AO5/best", "trends", "steps")
]
MONTHS = "/api/v1/statistics/months"


@pytest.fixture
def client() -> Iterator[TestClient]:
    # Without return values, so a test fails if a request reaches the service.
    api_app.dependency_overrides[get_statistics_service] = lambda: AsyncMock(
        StatisticsService
    )
    limiter.reset()
    client = TestClient(api_app, raise_server_exceptions=False)
    try:
        yield client
    finally:
        client.close()
        limiter.reset()
        api_app.dependency_overrides.clear()


@pytest.mark.parametrize("path", [*PATHS, f"{MONTHS}?time_zone=UTC"])
def test_every_endpoint_needs_a_signed_in_user(client: TestClient, path: str) -> None:
    assert client.get(path).status_code == 401


@pytest.mark.parametrize("path", PATHS)
def test_an_invalid_session_id_is_reported(client: TestClient, path: str) -> None:
    api_app.dependency_overrides[get_current_user] = lambda: AuthenticatedUser(
        id=UserId.new(), roles=(Role.USER,), session_id=uuid4()
    )

    response = client.get(path, params={"session_id": "latest"})

    assert response.status_code == 422
    details = response.json()["error"]["details"]
    assert [item["field"] for item in details] == ["session_id"]


def test_an_unknown_metric_is_reported(client: TestClient) -> None:
    api_app.dependency_overrides[get_current_user] = lambda: AuthenticatedUser(
        id=UserId.new(), roles=(Role.USER,), session_id=uuid4()
    )

    response = client.get("/api/v1/statistics/times/AO7/best")

    assert response.status_code == 422


@pytest.mark.parametrize("params", [{}, {"time_zone": "Mars/Olympus"}], ids=str)
def test_months_need_a_time_zone(client: TestClient, params: dict[str, str]) -> None:
    api_app.dependency_overrides[get_current_user] = lambda: AuthenticatedUser(
        id=UserId.new(), roles=(Role.USER,), session_id=uuid4()
    )

    response = client.get(MONTHS, params=params)

    assert response.status_code == 422
    details = response.json()["error"]["details"]
    assert [item["field"] for item in details] == ["time_zone"]
