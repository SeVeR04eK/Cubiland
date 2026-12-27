"""Signed-in requests with the real authentication and the real units of work.

The other API tests replace the authentication. But both use the session of the
request, and a unit of work cannot begin its transaction while the one of the
authentication is still open. Only the two together show that.
"""

import secrets
from collections.abc import AsyncIterator
from datetime import UTC, datetime, timedelta
from typing import Any
from uuid import uuid4

import httpx2
import pytest
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncEngine, AsyncSession, async_sessionmaker

from src.composition.data_export import SECTIONS
from src.core.config import settings
from src.core.rate_limiting import limiter
from src.infrastructure.database import session as session_module
from src.infrastructure.database.base import Base
from src.main import api_app
from src.modules.identity.domain.value_objects.role import Role
from src.modules.identity.infrastructure.models import (
    RefreshSessionModel,
    RoleModel,
    UserModel,
    UserRoleModel,
)
from src.modules.identity.infrastructure.password_hasher import Argon2IdPasswordHasher
from src.modules.identity.presentation.cookies import (
    CSRF_COOKIE_NAME,
    CSRF_HEADER_NAME,
)
from src.modules.user_profiles.infrastructure.models import UserProfileModel
from tests.integration.learning.test_course_content import import_courses
from tests.unit.content_management.builders import course, lesson, section

type Sessions = async_sessionmaker[AsyncSession]

pytestmark = pytest.mark.anyio

EMAIL, PASSWORD = "player@example.test", "a sufficiently long passphrase"
LESSON = lesson("Notation")
COURSE = course(section(LESSON))
ORIGIN = "http://localhost:3000"


async def _add_user(sessions: Sessions) -> None:
    user_id, now = uuid4(), datetime.now(UTC)
    async with sessions.begin() as session:
        role = RoleModel(name=Role.USER.value)
        session.add_all(
            [
                role,
                UserModel(
                    id=user_id,
                    email=EMAIL,
                    password_hash=Argon2IdPasswordHasher().hash(PASSWORD).value,
                    is_active=True,
                    is_verified=True,
                    created_at=now,
                    updated_at=now,
                ),
            ]
        )
        # The other rows reference these two.
        await session.flush()
        session.add_all(
            [
                UserRoleModel(user_id=user_id, role_id=role.id),
                UserProfileModel(
                    id=uuid4(),
                    user_id=user_id,
                    username="player_one",
                    display_name="Player One",
                    created_at=now,
                    updated_at=now,
                ),
            ]
        )


@pytest.fixture
async def client(
    isolated_engine: AsyncEngine, monkeypatch: pytest.MonkeyPatch
) -> AsyncIterator[httpx2.AsyncClient]:
    """A signed-in client of the application on the test database."""
    # Configured like the SessionFactory that it replaces.
    sessions = async_sessionmaker(
        isolated_engine, class_=AsyncSession, autoflush=False, expire_on_commit=False
    )
    monkeypatch.setattr(session_module, "SessionFactory", sessions)
    monkeypatch.setattr(settings, "cors_origins", ORIGIN)
    await _add_user(sessions)
    await import_courses(sessions, COURSE)
    limiter.reset()
    try:
        async with httpx2.AsyncClient(
            transport=httpx2.ASGITransport(app=api_app),
            base_url="http://testserver/api/v1/",
            headers={"Origin": ORIGIN},
        ) as opened:
            login = await opened.post(
                "auth/login", json={"identifier": EMAIL, "password": PASSWORD}
            )
            assert login.status_code == 200, login.text
            token = login.json()["access_token"]
            opened.headers["Authorization"] = f"Bearer {token}"
            yield opened
    finally:
        limiter.reset()


async def test_every_module_serves_signed_in_requests(
    client: httpx2.AsyncClient,
) -> None:
    async def call(
        method: str, path: str, body: Any = None, expected: int = 200
    ) -> Any:
        response = await client.request(method, path, json=body)
        assert response.status_code == expected, f"{method} {path}: {response.text}"
        return response.json() if response.content else None

    # Identity
    assert await call("GET", "auth/account") == {
        "email": EMAIL,
        "password_changed_at": None,
        "pending_email": None,
        "is_admin": False,
        "has_password": True,
        "google_email": None,
    }

    # User Profiles. Every change is read again by another request, which sees
    # only what was committed.
    await call("PATCH", "users/me", {"display_name": "Speedy"})
    assert (await call("GET", "users/me"))["display_name"] == "Speedy"
    await call("PATCH", "users/me/settings", {"inspection": "15S"})
    assert (await call("GET", "users/me/settings"))["inspection"] == "15S"

    # Learning
    await call("PUT", f"lessons/{LESSON.id}/progress")
    assert (await call("GET", f"lessons/{LESSON.id}/progress"))[
        "status"
    ] == "IN_PROGRESS"
    await call("POST", f"lessons/{LESSON.id}/complete")
    progress = await call("GET", f"courses/{COURSE.id}/progress")
    assert progress["completed_lesson_count"] == 1
    assert (await call("GET", "learning/streak?time_zone=UTC"))["day_count"] == 1

    # Solving
    solve = await call(
        "POST",
        "solves",
        {"duration_ms": 12_000, "solved_at": datetime.now(UTC).isoformat()},
        expected=201,
    )
    await call("PATCH", f"solves/{solve['id']}", {"penalty": "PLUS_TWO"})
    assert (await call("GET", f"solves/{solve['id']}"))["penalty"] == "PLUS_TWO"
    assert (await call("GET", "solves"))["pagination"]["total"] == 1
    session = await call("POST", "solve-sessions", {"name": "Evening"}, expected=201)
    await call("PATCH", f"solve-sessions/{session['id']}", {"name": "Morning"})
    names = [item["name"] for item in (await call("GET", "solve-sessions"))["items"]]
    assert "Morning" in names
    await call("DELETE", f"solve-sessions/{session['id']}", expected=204)

    # Statistics
    assert (await call("GET", "statistics/overview"))["solve_count"] == 1
    await call("GET", "statistics/times")
    await call("GET", "statistics/times/SINGLE/best")
    await call("GET", "statistics/trends")

    # Algorithms
    attempt = {
        "id": str(uuid4()),
        "duration_ms": 3_340,
        "performed_at": datetime.now(UTC).isoformat(),
    }
    await call("POST", "algorithms/pll-t/attempts", attempt, expected=201)
    assert (await call("GET", "algorithms/pll-t/attempts"))["best_ms"] == 3_340
    assert len((await call("GET", "algorithms/best-times"))["items"]) == 1

    await call("DELETE", f"solves/{solve['id']}", expected=204)
    assert (await call("GET", "solves"))["pagination"]["total"] == 0


async def test_logout_all_ends_the_session_of_the_request(
    client: httpx2.AsyncClient,
) -> None:
    csrf = client.cookies.get(CSRF_COOKIE_NAME)
    assert csrf is not None

    response = await client.post("auth/logout-all", headers={CSRF_HEADER_NAME: csrf})

    assert response.status_code == 204, response.text
    assert (await client.get("auth/account")).status_code == 401


async def test_changed_password_replaces_the_old_one_everywhere(
    client: httpx2.AsyncClient,
) -> None:
    async def sign_in(password: str) -> int:
        response = await client.post(
            "auth/login", json={"identifier": EMAIL, "password": password}
        )
        return response.status_code

    changed = await client.post(
        "auth/password/change",
        json={"current_password": PASSWORD, "new_password": "quite another passphrase"},
    )

    assert changed.status_code == 204, changed.text
    # The access token has not expired, but its session has ended.
    assert (await client.get("auth/account")).status_code == 401
    assert await sign_in(PASSWORD) == 401
    assert await sign_in("quite another passphrase") == 200


async def test_new_email_replaces_the_old_one_once_its_link_is_opened(
    client: httpx2.AsyncClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(secrets, "token_urlsafe", lambda _length: "from-the-link")

    async def request(address: str) -> int:
        response = await client.post(
            "auth/email/change", json={"new_email": address, "password": PASSWORD}
        )
        return response.status_code

    assert await request(EMAIL) == 409
    # The second request replaces the first one.
    assert await request("typo@example.test") == 204
    assert await request("new@example.test") == 204
    account = (await client.get("auth/account")).json()
    assert (account["email"], account["pending_email"]) == (EMAIL, "new@example.test")

    token = {"token": "from-the-link"}
    assert (await client.post("auth/email/confirm", json=token)).status_code == 204
    assert (await client.post("auth/email/confirm", json=token)).status_code == 400

    account = (await client.get("auth/account")).json()
    assert (account["email"], account["pending_email"]) == ("new@example.test", None)


async def test_user_signs_out_on_another_device(client: httpx2.AsyncClient) -> None:
    firefox = {"User-Agent": "Mozilla/5.0 (Android 16; Mobile) Firefox/146.0"}
    async with httpx2.AsyncClient(
        transport=httpx2.ASGITransport(app=api_app),
        base_url="http://testserver/api/v1/",
        headers={"Origin": ORIGIN, **firefox},
    ) as phone:

        async def use(response: httpx2.Response) -> None:
            assert response.status_code == 200, response.text
            token = response.json()["access_token"]
            phone.headers["Authorization"] = f"Bearer {token}"

        async def refresh() -> httpx2.Response:
            csrf = phone.cookies.get(CSRF_COOKIE_NAME) or ""
            return await phone.post("auth/refresh", headers={CSRF_HEADER_NAME: csrf})

        await use(
            await phone.post(
                "auth/login", json={"identifier": EMAIL, "password": PASSWORD}
            )
        )
        [seen_first, _] = (await client.get("auth/sessions")).json()
        await use(await refresh())

        [other, own] = (await client.get("auth/sessions")).json()
        # Refreshing keeps the place in the list and counts as its use.
        assert other["id"] == seen_first["id"]
        assert other["last_used_at"] > seen_first["last_used_at"]
        assert (other["browser"], other["system"]) == ("Firefox", "Android")
        assert (own["browser"], own["system"]) == (None, None)
        assert [other["is_current"], own["is_current"]] == [False, True]
        assert (await phone.get("auth/sessions")).json()[0]["is_current"] is True

        path = f"auth/sessions/{other['id']}"
        assert (await client.delete(path)).status_code == 204
        assert (await phone.get("auth/account")).status_code == 401
        assert (await refresh()).status_code == 401
        # Nothing is left to end there, and this browser is still signed in.
        assert (await client.delete(path)).status_code == 404
        assert (await client.get("auth/sessions")).json() == [own]


async def test_user_cannot_sign_out_someone_else(
    client: httpx2.AsyncClient, isolated_engine: AsyncEngine
) -> None:
    family = uuid4()
    async with AsyncSession(isolated_engine) as session, session.begin():
        now = datetime.now(UTC)
        stranger = UserModel(
            id=uuid4(),
            email="stranger@example.test",
            password_hash="hash",
            is_active=True,
            is_verified=True,
            created_at=now,
            updated_at=now,
        )
        session.add(stranger)
        await session.flush()
        session.add(
            RefreshSessionModel(
                id=uuid4(),
                user_id=stranger.id,
                token_hash="0" * 64,
                token_family_id=family,
                created_at=now,
                expires_at=now + timedelta(days=1),
            )
        )

    assert len((await client.get("auth/sessions")).json()) == 1
    assert (await client.delete(f"auth/sessions/{family}")).status_code == 404

    async with AsyncSession(isolated_engine) as session:
        revoked = await session.scalar(
            select(RefreshSessionModel.revoked_at).where(
                RefreshSessionModel.token_family_id == family
            )
        )
    assert revoked is None


async def test_download_holds_the_data_of_every_module(
    client: httpx2.AsyncClient,
) -> None:
    now = datetime.now(UTC).isoformat()
    for path, body in (
        (
            "solves",
            {
                "duration_ms": 12_000,
                "scramble": "R U",
                "note": "Lucky",
                "solved_at": now,
            },
        ),
        (
            "algorithms/pll-t/attempts",
            {"id": str(uuid4()), "duration_ms": 3_340, "performed_at": now},
        ),
    ):
        assert (await client.post(path, json=body)).status_code == 201
    await client.put("algorithms/oll-27/mark", json={"mark": "LEARNED"})
    await client.put("algorithms/pll-t/choice", json={"moves": "R U R'"})
    await client.post(f"lessons/{LESSON.id}/complete")
    await client.patch("users/me/settings", json={"inspection": "15S"})
    await client.get("progression/achievements")
    await client.put("progression/goals/SINGLE", json={"target": 10_000})

    response = await client.get("users/me/data")

    assert response.status_code == 200, response.text
    assert "cubiland-data.json" in response.headers["content-disposition"]
    assert response.headers["cache-control"] == "no-store"
    data = response.json()
    assert set(data) == {"exported_at", *SECTIONS}
    assert data["account"][0]["email"] == EMAIL
    assert data["profile"][0]["username"] == "player_one"
    assert data["settings"][0]["settings"]["inspection"] == "15S"
    assert data["lessons"][0]["lesson"] == "Notation"
    assert data["solves"][0]["scramble"] == "R U"
    assert data["solves"][0]["note"] == "Lucky"
    assert data["solves"][0]["session_id"] == data["solve_sessions"][0]["id"]
    assert data["algorithm_attempts"][0]["case_id"] == "pll-t"
    assert data["algorithm_marks"][0]["mark"] == "LEARNED"
    assert data["chosen_algorithms"][0]["moves"] == "R U R'"
    assert data["goals"][0]["target"] == 10_000
    assert len(data["sign_ins"]) == 1


async def test_deleted_account_leaves_nothing_behind(
    client: httpx2.AsyncClient, isolated_engine: AsyncEngine
) -> None:
    now = datetime.now(UTC).isoformat()
    await client.post("solves", json={"duration_ms": 12_000, "solved_at": now})
    await client.post(f"lessons/{LESSON.id}/complete")
    password = {"password": PASSWORD}

    wrong = await client.post("auth/account/delete", json={"password": "a guess"})
    assert wrong.status_code == 400
    assert (await client.post("auth/account/delete", json=password)).status_code == 204

    assert (await client.get("auth/account")).status_code == 403
    signed_in = await client.post(
        "auth/login", json={"identifier": EMAIL, "password": PASSWORD}
    )
    assert signed_in.status_code == 401
    async with AsyncSession(isolated_engine) as session:
        for table in Base.metadata.sorted_tables:
            if table.name == "identity_users" or "user_id" in table.columns:
                rows = await session.scalar(select(func.count()).select_from(table))
                assert rows == 0, table.name
