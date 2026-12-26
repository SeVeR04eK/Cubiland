from collections.abc import Iterator

import pytest
from fastapi.testclient import TestClient

from src.core.rate_limiting import limiter
from src.main import api_app
from src.modules.analytics.application.visit_service import Visit
from src.modules.analytics.presentation.dependencies import get_visit_service

URL = "/api/v1/page-views"


class RecordingService:
    def __init__(self) -> None:
        self.visits: list[Visit] = []

    async def count(self, visit: Visit, at: object) -> None:
        self.visits.append(visit)


@pytest.fixture
def service() -> Iterator[RecordingService]:
    recorder = RecordingService()
    limiter.reset()
    api_app.dependency_overrides[get_visit_service] = lambda: recorder
    yield recorder
    api_app.dependency_overrides.pop(get_visit_service)
    limiter.reset()


def test_counts_a_page_without_setting_a_cookie(service: RecordingService) -> None:
    response = TestClient(api_app).post(
        URL,
        json={"page": "/algorithms/pll-t", "referrer": "www.google.com"},
        headers={"User-Agent": "Firefox"},
    )

    assert response.status_code == 204
    assert "set-cookie" not in response.headers
    [visit] = service.visits
    assert (visit.page, visit.referrer) == ("/algorithms/pll-t", "www.google.com")
    assert visit.user_agent == "Firefox"


@pytest.mark.parametrize(
    "body",
    [
        {"page": "/reset-password?token=secret"},
        {"page": "timer"},
        {"page": "//evil"},
        {"page": "/" + "a" * 200},
        {"page": "/", "referrer": "https://www.google.com/search?q=me"},
    ],
)
def test_refuses_queries_and_whole_addresses(
    service: RecordingService, body: dict[str, str]
) -> None:
    assert TestClient(api_app).post(URL, json=body).status_code == 422
    assert service.visits == []


def test_works_without_redis() -> None:
    limiter.reset()
    api_app.dependency_overrides[get_visit_service] = lambda: None
    try:
        response = TestClient(api_app).post(URL, json={"page": "/"})
    finally:
        api_app.dependency_overrides.pop(get_visit_service)
    assert response.status_code == 204
