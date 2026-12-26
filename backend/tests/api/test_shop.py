"""Authentication and validation of the shop endpoints.

What they do is tested against PostgreSQL in tests/integration/shop.
"""

from collections.abc import Iterator

import pytest
from fastapi.testclient import TestClient

from src.core.rate_limiting import limiter
from src.main import api_app


@pytest.fixture
def client() -> Iterator[TestClient]:
    limiter.reset()
    try:
        with TestClient(api_app) as opened:
            yield opened
    finally:
        limiter.reset()


@pytest.mark.parametrize(
    ("method", "path"),
    [
        ("GET", "/shop"),
        ("GET", "/shop/coins"),
        ("GET", "/shop/look"),
        ("POST", "/shop/items/MAT_MOSS/buy"),
        ("POST", "/shop/items/MAT_MOSS/use"),
    ],
)
def test_the_shop_needs_an_account(client: TestClient, method: str, path: str) -> None:
    assert client.request(method, f"/api/v1{path}").status_code == 401
