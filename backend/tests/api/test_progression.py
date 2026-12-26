"""Authentication of the progression endpoints.

What they do is tested against PostgreSQL in tests/integration/progression.
"""

from fastapi.testclient import TestClient

from src.core.rate_limiting import limiter
from src.main import api_app


def test_achievements_need_an_account() -> None:
    limiter.reset()
    try:
        with TestClient(api_app) as client:
            response = client.get("/api/v1/progression/achievements")
    finally:
        limiter.reset()

    assert response.status_code == 401
