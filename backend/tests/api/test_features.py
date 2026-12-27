from collections.abc import Iterator

import pytest
from fastapi.testclient import TestClient

from src.core.config import settings
from src.main import api_app


@pytest.fixture
def client() -> Iterator[TestClient]:
    with TestClient(api_app) as client:
        yield client


@pytest.mark.parametrize("is_on", [True, False])
@pytest.mark.parametrize(
    ("feature", "setting"),
    [
        ("chat", "chat_enabled"),
        ("premium", "premium_enabled"),
        ("bluetooth", "bluetooth_enabled"),
    ],
)
def test_a_setting_switches_each_feature(
    client: TestClient,
    monkeypatch: pytest.MonkeyPatch,
    feature: str,
    setting: str,
    is_on: bool,
) -> None:
    monkeypatch.setattr(settings, setting, is_on)

    response = client.get("/api/v1/features")

    assert response.status_code == 200
    assert response.json()[feature] is is_on
