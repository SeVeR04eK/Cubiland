import logging
from collections.abc import Iterator
from typing import Any
from uuid import uuid4

import httpx
import pytest
import sentry_sdk
import structlog
from fastapi import FastAPI
from fastapi.testclient import TestClient
from pydantic import SecretStr
from sentry_sdk.envelope import Envelope
from sentry_sdk.transport import Transport

from src.core.config import settings
from src.infrastructure import error_tracking
from src.infrastructure.celery_app import monitoring_tasks


@pytest.fixture
def events(monkeypatch: pytest.MonkeyPatch) -> Iterator[list[dict[str, Any]]]:
    """Track errors as in production, but keep the events instead of sending them."""
    sent: list[dict[str, Any]] = []

    class Recorder(Transport):
        def capture_envelope(self, envelope: Envelope) -> None:
            event = envelope.get_event()
            if event is not None:
                sent.append(dict(event))

    init = sentry_sdk.init
    monkeypatch.setattr(
        error_tracking.sentry_sdk,
        "init",
        lambda **options: init(**options, transport=Recorder),
    )
    monkeypatch.setattr(settings, "sentry_dsn", SecretStr("https://key@example.test/1"))
    error_tracking.start_error_tracking()
    yield sent
    sentry_sdk.get_client().close()
    init()


@pytest.mark.parametrize("dsn", [None, SecretStr(""), SecretStr(" ")])
def test_nothing_is_tracked_without_an_address(
    monkeypatch: pytest.MonkeyPatch, dsn: SecretStr | None
) -> None:
    monkeypatch.setattr(settings, "sentry_dsn", dsn)
    monkeypatch.setattr(
        error_tracking.sentry_sdk, "init", lambda **_: pytest.fail("started")
    )

    error_tracking.start_error_tracking()


def test_a_failed_request_is_reported_without_personal_data(
    events: list[dict[str, Any]],
) -> None:
    app = FastAPI()
    # The report holds lines of this file, so the value must not be one of them.
    secret = uuid4().hex

    @app.post("/lessons/{lesson}")
    async def fail(lesson: str, body: dict[str, str]) -> None:
        copied = body["password"]
        raise ValueError(f"Key (password)=({copied}) already exists")

    with TestClient(app, raise_server_exceptions=False) as client:
        client.cookies.set("cubiland_refresh", secret)
        response = client.post(
            f"/lessons/one?token={secret}",
            json={"password": secret},
            headers={
                "Authorization": f"Bearer {secret}",
                "User-Agent": secret,
                "X-Forwarded-For": secret,
            },
        )

    assert response.status_code == 500
    [event] = events
    [error] = event["exception"]["values"]
    assert error["type"] == "ValueError"
    assert error["stacktrace"]["frames"][-1]["function"] == "fail"
    assert event["request"]["url"].endswith("/lessons/one")
    assert secret not in str(event)
    assert "user" not in event


def test_errors_in_the_log_are_grouped_by_their_name(
    events: list[dict[str, Any]],
) -> None:
    record = structlog.stdlib.ProcessorFormatter.wrap_for_formatter(
        None,
        "error",
        {
            "event": "client_error",
            "message": "x",
            "page": "/timer",
            "exception": "Traceback ...\nValueError: Key (email)=(a@example.test)",
        },
    )
    logger = logging.getLogger("tests.error_tracking")
    logger.warning(*record[0], **record[1])
    logger.error(*record[0], **record[1])

    [event] = events
    assert event["logentry"]["message"] == "client_error"
    assert event["fingerprint"] == ["client_error", "x"]
    assert event["extra"] == {"message": "x", "page": "/timer"}


def test_an_unhandled_exception_is_not_reported_twice(
    events: list[dict[str, Any]],
) -> None:
    logging.getLogger("src.core.exceptions").error("unhandled_application_error")

    assert events == []


def test_heartbeat_calls_the_address(monkeypatch: pytest.MonkeyPatch) -> None:
    calls: list[str] = []

    def answer(url: str, *, timeout: float) -> httpx.Response:
        calls.append(url)
        return httpx.Response(200, request=httpx.Request("GET", url))

    monkeypatch.setattr(monitoring_tasks.httpx, "get", answer)
    monkeypatch.setattr(settings, "heartbeat_url", None)
    monitoring_tasks.send_heartbeat()
    assert calls == []

    monkeypatch.setattr(settings, "heartbeat_url", SecretStr("https://ping.test/1"))
    monitoring_tasks.send_heartbeat()
    assert calls == ["https://ping.test/1"]
