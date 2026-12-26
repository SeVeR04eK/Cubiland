import asyncio
from datetime import UTC, datetime, timedelta

import pytest

from src.modules.identity.application.account_emails import (
    render_password_changed_email,
)
from src.modules.identity.application.account_service import AccountService
from src.modules.identity.domain.entities.refresh_session import RefreshSession
from src.modules.identity.domain.entities.user import User
from src.modules.identity.domain.exceptions import (
    InvalidCredentialsError,
    InvalidPasswordError,
    LoginRateLimitExceededError,
    UserNotFoundError,
)
from src.modules.identity.domain.value_objects.email import Email
from src.modules.identity.domain.value_objects.password_hash import PasswordHash
from tests.unit.identity.test_auth_service import (
    NOW,
    USER_ID,
    FakeClock,
    FakePasswordHasher,
    FakeSessions,
    FakeUnitOfWork,
    FakeUsers,
    _session,
)

CURRENT = "the current passphrase"
NEW = "another long passphrase"
IP = "127.0.0.1"


class FakeThrottle:
    def __init__(self) -> None:
        self.limited = False
        self.calls: list[str] = []

    async def is_limited(self, identity: Email, _client_ip: str) -> bool:
        assert identity == Email("player@example.com")
        return self.limited

    async def record_failure(self, _identity: Email, _client_ip: str) -> None:
        self.calls.append("failure")

    async def clear(self, _identity: Email, _client_ip: str) -> None:
        self.calls.append("clear")


class BreachedPasswords:
    async def is_compromised(self, _password: str) -> bool:
        return True


def _account(sessions: list[RefreshSession] | None = None, **adapters):
    created = NOW - timedelta(days=30)
    user = User.create(
        Email("player@example.com"),
        PasswordHash(f"hashed:{CURRENT}"),
        user_id=USER_ID,
        created_at=created,
    )
    user.verify_email(at=created)
    work = FakeUnitOfWork(FakeUsers(user), FakeSessions(sessions or []))
    service = AccountService(
        unit_of_work=work,
        password_hasher=FakePasswordHasher(),
        clock=FakeClock(),
        frontend_url="https://cubiland.example/",
        **adapters,
    )
    return service, work


def test_get_account_returns_the_account_until_it_is_gone() -> None:
    service, work = _account()

    account = asyncio.run(service.get_account(USER_ID))
    assert account.email == Email("player@example.com")
    assert account.password_changed_at is None

    work.users.user = None
    with pytest.raises(UserNotFoundError):
        asyncio.run(service.get_account(USER_ID))


def test_change_password_ends_every_session_and_tells_the_owner() -> None:
    session = _session("here")
    throttle = FakeThrottle()
    service, work = _account([session], account_login_throttle=throttle)

    asyncio.run(service.change_password(USER_ID, CURRENT, NEW, IP))

    assert work.users.user.password_hash == PasswordHash(f"hashed:{NEW}")
    assert work.users.user.password_changed_at == NOW
    assert work.sessions.by_id[session.id].revoked_at is not None
    work.password_reset_tokens.invalidate_active_for_user.assert_awaited_once_with(
        USER_ID, at=NOW
    )
    [record] = work.email_outbox.records.values()
    message = record["message"]
    assert message.recipient == "player@example.com"
    assert "https://cubiland.example/forgot-password" in message.body
    assert NEW not in message.body
    assert throttle.calls == ["clear"]


def test_change_password_needs_the_current_password() -> None:
    session = _session("here")
    throttle = FakeThrottle()
    service, work = _account([session], account_login_throttle=throttle)

    with pytest.raises(InvalidCredentialsError):
        asyncio.run(service.change_password(USER_ID, "a wrong passphrase", NEW, IP))

    assert throttle.calls == ["failure"]
    assert work.users.user.password_hash == PasswordHash(f"hashed:{CURRENT}")
    assert work.sessions.by_id[session.id].revoked_at is None


def test_change_password_is_refused_after_too_many_failures() -> None:
    throttle = FakeThrottle()
    throttle.limited = True
    service, work = _account(account_login_throttle=throttle)

    with pytest.raises(LoginRateLimitExceededError):
        asyncio.run(service.change_password(USER_ID, CURRENT, NEW, IP))

    assert work.users.user.password_changed_at is None


def test_change_password_refuses_a_breached_password() -> None:
    service, work = _account(compromised_password_checker=BreachedPasswords())

    with pytest.raises(InvalidPasswordError):
        asyncio.run(service.change_password(USER_ID, CURRENT, NEW, IP))

    assert work.users.user.password_changed_at is None


def test_change_password_gives_way_to_a_change_that_was_faster() -> None:
    service, work = _account()

    async def changed_meanwhile(_user_id):
        work.users.user = User.create(
            Email("player@example.com"),
            PasswordHash("hashed:from another device"),
            user_id=USER_ID,
            created_at=NOW,
        )
        return work.users.user

    work.users.get_by_id_for_update = changed_meanwhile

    with pytest.raises(InvalidCredentialsError):
        asyncio.run(service.change_password(USER_ID, CURRENT, NEW, IP))

    assert work.users.user.password_hash == PasswordHash("hashed:from another device")


def test_password_changed_email_names_the_moment() -> None:
    body = render_password_changed_email(
        "https://cubiland.example", datetime(2026, 12, 5, 7, 4, tzinfo=UTC)
    )

    assert "on 5 December 2026 at 07:04 UTC" in body
