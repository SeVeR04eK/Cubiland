"""The way through Google against PostgreSQL, with a stand-in for Google."""

import re
from collections.abc import AsyncIterator
from datetime import UTC, datetime, timedelta
from urllib.parse import parse_qs, urlsplit
from uuid import uuid4

import httpx2
import pytest
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from src.core.config import settings
from src.core.rate_limiting import limiter
from src.infrastructure.database.session import get_session
from src.main import api_app
from src.modules.identity.application.exceptions import GoogleSignInError
from src.modules.identity.domain.value_objects.email import Email
from src.modules.identity.domain.value_objects.google_identity import GoogleIdentity
from src.modules.identity.infrastructure.email_outbox_repository import (
    SqlAlchemyEmailOutboxRepository,
)
from src.modules.identity.infrastructure.models import (
    EmailOutboxModel,
    GoogleAccountModel,
    RoleModel,
    UserModel,
    UserRoleModel,
)
from src.modules.identity.infrastructure.password_hasher import Argon2IdPasswordHasher
from src.modules.identity.presentation.dependencies import (
    get_google_provider,
)

pytestmark = pytest.mark.anyio

type Sessions = async_sessionmaker[AsyncSession]

PASSWORD = "right up right down"
MARTA = GoogleIdentity("1097", Email("marta@example.com"))


class FakeGoogle:
    """Whoever opens its page is ``person``."""

    person = MARTA

    def authorization_url(self, *, state: str, nonce: str, code_challenge: str) -> str:
        self.nonce = nonce
        return f"https://google.test/?state={state}&challenge={code_challenge}"

    async def identify(
        self, code: str, *, nonce: str, code_verifier: str
    ) -> GoogleIdentity:
        if code != "good" or nonce != self.nonce or len(code_verifier) < 43:
            raise GoogleSignInError("Google did not accept the code.")
        return self.person


class Browser(httpx2.AsyncClient):
    google: FakeGoogle
    sessions: Sessions

    async def go_to_google(self, **body: str) -> str:
        """Leave for Google, and return the state with which it leads back."""
        response = await self.post("auth/google/start", json=body)
        assert response.status_code == 200, response.text
        return parse_qs(urlsplit(response.json()["url"]).query)["state"][0]

    async def come_back(self, state: str, code: str = "good") -> str:
        """Return the page of the website that opens."""
        response = await self.get(
            "auth/google/callback", params={"state": state, "code": code}
        )
        assert response.status_code == 303, response.text
        assert response.headers["location"].startswith(settings.frontend_url)
        return response.headers["location"].removeprefix(settings.frontend_url)

    async def through_google(self, **body: str) -> str:
        return await self.come_back(await self.go_to_google(**body))

    async def sign_in(self) -> None:
        """Get an access token with the cookies, as the website does."""
        response = await self.post(
            "auth/refresh",
            headers={
                "Origin": settings.cors_origin_list[0],
                "X-CSRF-Token": self.cookies["cubiland_csrf"],
            },
        )
        assert response.status_code == 200, response.text
        self.headers["Authorization"] = f"Bearer {response.json()['access_token']}"

    async def add_user(self, *, is_verified: bool = True) -> UserModel:
        now = datetime.now(UTC)
        user = UserModel(
            id=uuid4(),
            email="marta@example.com",
            password_hash=Argon2IdPasswordHasher().hash(PASSWORD).value,
            is_active=True,
            is_verified=is_verified,
            created_at=now,
            updated_at=now,
        )
        async with self.sessions.begin() as session:
            session.add(user)
            await session.flush()
            session.add(UserRoleModel(user_id=user.id, role_id=1))
        return user

    async def sign_in_with_password(self) -> None:
        response = await self.post(
            "auth/login",
            json={"identifier": "marta@example.com", "password": PASSWORD},
        )
        assert response.status_code == 200, response.text
        self.headers["Authorization"] = f"Bearer {response.json()['access_token']}"


@pytest.fixture
async def browser(
    isolated_session_factory: Sessions, monkeypatch: pytest.MonkeyPatch
) -> AsyncIterator[Browser]:
    async def session() -> AsyncIterator[AsyncSession]:
        async with isolated_session_factory() as opened:
            yield opened

    async with isolated_session_factory.begin() as opened:
        opened.add(RoleModel(id=1, name="USER"))
    google = FakeGoogle()
    monkeypatch.setattr(limiter, "enabled", False)
    async with Browser(
        transport=httpx2.ASGITransport(app=api_app), base_url="http://test/api/v1/"
    ) as client:
        client.google = google
        client.sessions = isolated_session_factory
        api_app.dependency_overrides[get_session] = session
        api_app.dependency_overrides[get_google_provider] = lambda: google
        try:
            yield client
        finally:
            api_app.dependency_overrides.pop(get_session, None)
            api_app.dependency_overrides.pop(get_google_provider, None)


async def test_a_new_user_chooses_a_username_and_is_signed_in(browser: Browser) -> None:
    assert await browser.through_google(return_to="/timer") == (
        "/register/google?from=%2Ftimer"
    )

    identity = await browser.get("auth/google/identity")
    assert identity.json() == {"email": "marta@example.com"}
    assert identity.headers["cache-control"] == "no-store"
    created = await browser.post("auth/google/register", json={"username": "marta"})
    assert created.status_code == 201
    browser.headers["Authorization"] = f"Bearer {created.json()['access_token']}"

    account = (await browser.get("auth/account")).json()
    assert account["email"] == account["google_email"] == "marta@example.com"
    assert account["has_password"] is False
    # What Google said is used up.
    used_up = await browser.get("auth/google/identity")
    assert used_up.status_code == 410
    # Or the browser would answer by itself, also after the next visit to Google.
    assert used_up.headers["cache-control"] == "no-store"

    # From now on, the Google account is enough.
    browser.cookies.clear()
    assert await browser.through_google(return_to="/timer?x=1#y") == "/timer?x=1#y"
    await browser.sign_in()
    assert (await browser.get("auth/account")).status_code == 200


async def test_a_taken_username_leaves_another_try(browser: Browser) -> None:
    await browser.through_google()
    await browser.post("auth/google/register", json={"username": "marta"})
    browser.google.person = GoogleIdentity("1098", Email("other@example.com"))
    await browser.through_google()

    taken = await browser.post("auth/google/register", json={"username": "marta"})
    assert taken.status_code == 409
    invalid = await browser.post("auth/google/register", json={"username": "a b c"})
    assert invalid.status_code == 422
    free = await browser.post("auth/google/register", json={"username": "martha"})
    assert free.status_code == 201


async def test_an_account_with_the_address_is_connected_with_its_password(
    browser: Browser,
) -> None:
    await browser.add_user()

    assert await browser.through_google(return_to="/timer#solves") == (
        "/login/google?from=%2Ftimer%23solves"
    )
    # The address alone opens nothing.
    assert "cubiland_refresh" not in browser.cookies
    assert (
        await browser.post("auth/google/register", json={"username": "marta"})
    ).status_code == 409

    await browser.sign_in_with_password()
    wrong = await browser.post("auth/google/connect", json={"password": "wrong"})
    assert wrong.status_code == 400
    right = await browser.post("auth/google/connect", json={"password": PASSWORD})
    assert right.status_code == 204
    assert (await browser.get("auth/account")).json()["google_email"] == (
        "marta@example.com"
    )
    async with browser.sessions() as session:
        assert len((await session.scalars(select(EmailOutboxModel))).all()) == 1

    browser.cookies.clear()
    assert await browser.through_google() == "/"


async def test_an_account_that_was_never_confirmed_goes_to_the_owner_of_the_address(
    browser: Browser,
) -> None:
    user = await browser.add_user(is_verified=False)

    assert await browser.through_google() == "/"

    async with browser.sessions() as session:
        stored = await session.get_one(UserModel, user.id)
        assert stored.is_verified
        # Someone else can have chosen it.
        assert stored.password_hash is None


async def test_a_deactivated_account_stays_closed(browser: Browser) -> None:
    user = await browser.add_user()
    async with browser.sessions.begin() as session:
        (await session.get_one(UserModel, user.id)).is_active = False
        session.add(
            GoogleAccountModel(
                user_id=user.id,
                subject=MARTA.subject,
                email=MARTA.email.value,
                connected_at=datetime.now(UTC),
            )
        )

    assert await browser.through_google() == "/login?google=failed"
    assert "cubiland_refresh" not in browser.cookies


async def test_only_the_browser_that_left_can_come_back(browser: Browser) -> None:
    state = await browser.go_to_google()

    assert await browser.come_back("another") == "/login?google=failed"
    # The attempt is over, also for the right state.
    assert await browser.come_back(state) == "/login?google=failed"

    state = await browser.go_to_google()
    assert await browser.come_back(state, code="bad") == ("/login?google=failed")


async def test_whoever_does_not_agree_at_google_comes_back_to_the_page(
    browser: Browser,
) -> None:
    for purpose, page in (
        ("SIGN_IN", "/login?from=%2Faccount&google=cancelled"),
        ("CONNECT", "/account?google=cancelled"),
    ):
        state = await browser.go_to_google(purpose=purpose, return_to="/account")
        response = await browser.get(
            "auth/google/callback", params={"state": state, "error": "access_denied"}
        )
        assert response.headers["location"] == f"{settings.frontend_url}{page}"


@pytest.mark.parametrize(
    "return_to", ["//evil.test", "/\\evil.test", "https://evil.test", "timer", "/a b"]
)
async def test_the_way_back_stays_on_the_website(
    browser: Browser, return_to: str
) -> None:
    response = await browser.post("auth/google/start", json={"return_to": return_to})
    assert response.status_code == 422


async def test_google_is_connected_and_disconnected_in_the_account(
    browser: Browser,
) -> None:
    await browser.add_user()
    await browser.sign_in_with_password()
    browser.google.person = GoogleIdentity("1098", Email("work@example.com"))

    page = await browser.through_google(purpose="CONNECT", return_to="/account")
    assert page == "/account?google=connect"
    body = {"password": PASSWORD}
    assert (await browser.post("auth/google/connect", json=body)).status_code == 204
    # It is used up, and there cannot be a second one.
    assert (await browser.post("auth/google/connect", json=body)).status_code == 410
    browser.google.person = MARTA
    await browser.through_google(purpose="CONNECT", return_to="/account")
    assert (await browser.post("auth/google/connect", json=body)).status_code == 409

    wrong = await browser.post("auth/google/disconnect", json={"password": "wrong"})
    assert wrong.status_code == 400
    assert (await browser.post("auth/google/disconnect", json=body)).status_code == 204
    assert (await browser.get("auth/account")).json()["google_email"] is None


async def test_google_takes_the_place_of_a_password_that_is_not_there(
    browser: Browser,
) -> None:
    await browser.through_google()
    created = await browser.post("auth/google/register", json={"username": "marta"})
    browser.headers["Authorization"] = f"Bearer {created.json()['access_token']}"
    change = {"new_email": "new@example.com"}

    assert (await browser.post("auth/email/change", json=change)).status_code == 400
    assert (await browser.post("auth/account/delete", json={})).status_code == 400
    # The last way in has to stay.
    last = await browser.post("auth/google/disconnect", json={"password": "any"})
    assert last.status_code == 409

    # Another Google account does not show who the owner is.
    browser.google.person = GoogleIdentity("1098", Email("other@example.com"))
    await browser.through_google(purpose="CONFIRM", return_to="/account")
    assert (await browser.post("auth/account/delete", json={})).status_code == 400

    browser.google.person = MARTA
    page = await browser.through_google(purpose="CONFIRM", return_to="/account/email")
    assert page == "/account/email?google=confirmed"
    assert (await browser.post("auth/email/change", json=change)).status_code == 204
    assert (await browser.post("auth/account/delete", json={})).status_code == 204
    async with browser.sessions() as session:
        assert (await session.scalars(select(UserModel))).all() == []
        assert (await session.scalars(select(GoogleAccountModel))).all() == []


async def test_nothing_of_it_is_there_while_it_is_switched_off(
    browser: Browser,
) -> None:
    api_app.dependency_overrides.pop(get_google_provider)

    assert (await browser.get("features")).json()["google_sign_in"] is False
    for method, path in (
        ("POST", "start"),
        ("GET", "callback"),
        ("GET", "identity"),
        ("POST", "register"),
        ("POST", "connect"),
        ("POST", "disconnect"),
    ):
        response = await browser.request(method, f"auth/google/{path}", json={})
        assert response.status_code == 404, path


async def test_a_password_can_be_chosen_later_with_a_link(browser: Browser) -> None:
    await browser.through_google()
    created = await browser.post("auth/google/register", json={"username": "marta"})
    browser.headers["Authorization"] = f"Bearer {created.json()['access_token']}"
    # Without a password, none is right.
    login = {"identifier": "marta@example.com", "password": PASSWORD}
    assert (await browser.post("auth/login", json=login)).status_code == 401

    address = {"email": "marta@example.com"}
    assert (await browser.post("auth/password/forgot", json=address)).status_code == 204

    async with browser.sessions.begin() as session:
        outbox = SqlAlchemyEmailOutboxRepository(session)
        now = datetime.now(UTC) + timedelta(minutes=1)
        [message_id] = await outbox.list_pending_ids(10, at=now)
        message = await outbox.claim(
            message_id, at=now, lease=timedelta(minutes=1), lease_token=uuid4()
        )
    assert message is not None
    [token] = re.findall(r"token=([\w-]+)", message.body)
    reset = {"token": token, "new_password": PASSWORD}
    assert (await browser.post("auth/password/reset", json=reset)).status_code == 204

    await browser.sign_in_with_password()
    body = {"password": PASSWORD}
    assert (await browser.post("auth/google/disconnect", json=body)).status_code == 204
