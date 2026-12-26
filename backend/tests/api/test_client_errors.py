from collections.abc import Iterator

import pytest
from fastapi.testclient import TestClient
from structlog.testing import capture_logs

from src.core.rate_limiting import limiter
from src.main import api_app

URL = "/api/v1/client-errors"
ERROR = {
    "message": "TypeError: x is undefined",
    "stack": "at Timer (/assets/index.js:1:2)",
    "page": "/timer",
}


@pytest.fixture
def client() -> Iterator[TestClient]:
    limiter.reset()
    with TestClient(api_app) as client:
        yield client
    limiter.reset()


def test_an_error_of_a_browser_is_written_to_the_log(client: TestClient) -> None:
    with capture_logs() as logs:
        response = client.post(URL, json=ERROR)

    assert response.status_code == 204
    assert {"event": "client_error", "log_level": "error", **ERROR} in logs


@pytest.mark.parametrize(
    "change",
    [
        {"message": ""},
        {"message": "x" * 501},
        {"stack": "x" * 8001},
        {"page": "/reset-password?token=secret"},
        {"page": "https://example.test/"},
    ],
)
def test_other_content_is_refused(client: TestClient, change: dict[str, str]) -> None:
    assert client.post(URL, json=ERROR | change).status_code == 422


def test_one_browser_cannot_flood_the_log(client: TestClient) -> None:
    answers = [client.post(URL, json=ERROR).status_code for _ in range(11)]

    assert answers == [204] * 10 + [429]
