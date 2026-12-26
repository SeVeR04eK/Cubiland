"""Authentication and validation of the progression endpoints.

What they do is tested against PostgreSQL in tests/integration/progression.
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

GOAL = "/api/v1/progression/goals/AO12"


@pytest.fixture
def client() -> Iterator[TestClient]:
    limiter.reset()
    try:
        with TestClient(api_app) as client:
            yield client
    finally:
        limiter.reset()
        api_app.dependency_overrides.clear()


@pytest.fixture
def signed_in() -> None:
    api_app.dependency_overrides[get_current_user] = lambda: AuthenticatedUser(
        id=UserId.new(), roles=(Role.USER,), session_id=uuid4()
    )


@pytest.mark.parametrize(
    ("method", "path"),
    [
        ("GET", "/api/v1/progression/achievements"),
        ("GET", "/api/v1/progression/goals"),
        ("PUT", GOAL),
        ("DELETE", GOAL),
    ],
)
def test_every_endpoint_needs_a_signed_in_user(
    client: TestClient, method: str, path: str
) -> None:
    body = {"target": 20_000} if method == "PUT" else None

    assert client.request(method, path, json=body).status_code == 401


@pytest.mark.usefixtures("signed_in")
@pytest.mark.parametrize(
    "body",
    [{}, {"target": 0}, {"target": 20.5}, {"target": "20"}, {"target": 1, "by": 1}],
    ids=str,
)
def test_target_is_a_positive_number(client: TestClient, body: Any) -> None:
    assert client.put(GOAL, json=body).status_code == 422


@pytest.mark.usefixtures("signed_in")
@pytest.mark.parametrize("method", ["PUT", "DELETE"])
def test_other_kinds_of_goals_are_rejected(client: TestClient, method: str) -> None:
    body = {"target": 20_000} if method == "PUT" else None

    response = client.request(method, "/api/v1/progression/goals/MO3", json=body)

    assert response.status_code == 422
