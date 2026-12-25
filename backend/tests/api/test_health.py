from collections.abc import Iterator
from datetime import UTC, datetime, timedelta

import pytest
from fastapi.testclient import TestClient

from src.core.rate_limiting import limiter
from src.infrastructure.health import DependencyHealth, check_dependencies
from src.main import api_app

ALL_HEALTHY = {"database": True, "redis": True, "rabbitmq": True}


@pytest.fixture
def client() -> Iterator[TestClient]:
    client = TestClient(api_app, raise_server_exceptions=False)
    try:
        yield client
    finally:
        client.close()
        api_app.dependency_overrides.pop(check_dependencies, None)


def _set_health(**health: bool) -> None:
    api_app.dependency_overrides[check_dependencies] = lambda: DependencyHealth(
        **health
    )


def test_liveness_does_not_check_the_dependencies(client: TestClient) -> None:
    def fail() -> None:
        raise AssertionError("Liveness must not depend on another service.")

    api_app.dependency_overrides[check_dependencies] = fail

    response = client.get("/health/live")

    assert response.status_code == 200
    assert response.json() == {"status": "alive"}


def test_readiness_describes_the_service_and_its_dependencies(
    client: TestClient,
) -> None:
    _set_health(**ALL_HEALTHY)

    response = client.get("/health/ready")

    assert response.status_code == 200
    body = response.json()
    timestamp = datetime.fromisoformat(body.pop("timestamp"))
    assert timestamp.utcoffset() == timedelta(0)
    assert abs(datetime.now(UTC) - timestamp) < timedelta(minutes=1)
    assert body == {
        "status": "healthy",
        "service": "Cubiland API",
        "version": "0.1.0",
        "dependencies": dict.fromkeys(ALL_HEALTHY, "healthy"),
    }


@pytest.mark.parametrize("unavailable", ALL_HEALTHY)
def test_one_unavailable_dependency_makes_the_service_unready(
    client: TestClient, unavailable: str
) -> None:
    _set_health(**{**ALL_HEALTHY, unavailable: False})

    response = client.get("/health/ready")

    assert response.status_code == 503
    body = response.json()
    assert body["status"] == "unhealthy"
    assert body["dependencies"] == {
        **dict.fromkeys(ALL_HEALTHY, "healthy"),
        unavailable: "unhealthy",
    }


def test_health_checks_work_while_the_rate_limiter_has_no_storage(
    client: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    def unreachable(*_args: object, **_kwargs: object) -> bool:
        raise ConnectionError

    # As in production while Redis is down: the limiter refuses every request.
    monkeypatch.setattr(limiter.limiter, "hit", unreachable)
    monkeypatch.setattr(limiter, "_swallow_errors", False)
    _set_health(**{**ALL_HEALTHY, "redis": False})

    assert client.get("/api/v1/courses").status_code == 500
    assert client.get("/health/live").status_code == 200
    assert client.get("/health/ready").status_code == 503


def test_openapi_documents_both_answers_of_the_readiness_check() -> None:
    paths = api_app.openapi()["paths"]

    assert "/health" not in paths
    assert "200" in paths["/health/live"]["get"]["responses"]
    schemas = [
        paths["/health/ready"]["get"]["responses"][code]["content"]["application/json"][
            "schema"
        ]
        for code in ("200", "503")
    ]
    assert schemas == [{"$ref": "#/components/schemas/ReadinessResponse"}] * 2
