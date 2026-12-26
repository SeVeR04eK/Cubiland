import time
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


def test_tokens_and_email_addresses_are_not_written_to_the_log(
    client: TestClient,
) -> None:
    error = {
        "message": 'No answer from "/reset-password?token=secret" for ann@example.test',
        "stack": (
            "Error: /verify-email#token=secret&next=/timer failed\n"
            "    at open (https://cubiland.test/assets/index.js:1:2)\n"
            "open@https://cubiland.test/assets/index.js:1:2"
        ),
        "page": "/reset-password",
    }
    with capture_logs() as logs:
        client.post(URL, json=error)

    [entry] = [log for log in logs if log["event"] == "client_error"]
    assert entry["message"] == (
        'No answer from "/reset-password?[removed]" for [removed]'
    )
    assert entry["stack"] == (
        "Error: /verify-email#[removed] failed\n"
        "    at open (https://cubiland.test/assets/index.js:1:2)\n"
        "open@https://cubiland.test/assets/index.js:1:2"
    )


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


@pytest.mark.parametrize("text", ["a", "?", "a@", "a.", "?=", "a@b.c "])
def test_no_text_keeps_the_api_busy(client: TestClient, text: str) -> None:
    started = time.perf_counter()

    client.post(URL, json=ERROR | {"stack": (text * 8000)[:8000]})

    assert time.perf_counter() - started < 1


def test_one_browser_cannot_flood_the_log(client: TestClient) -> None:
    answers = [client.post(URL, json=ERROR).status_code for _ in range(11)]

    assert answers == [204] * 10 + [429]
