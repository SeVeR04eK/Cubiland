import asyncio
import re
from datetime import UTC, datetime, timedelta
from unittest.mock import AsyncMock, Mock, call

import pytest

from src.modules.identity.application.account_emails import (
    account_emails_in,
)
from src.modules.identity.application.account_service import AccountService
from src.modules.identity.application.email_outbox import EmailDeliveryMessage
from src.modules.identity.application.exceptions import SubscriptionNotEndedError
from src.modules.identity.domain.entities.email_change import EmailChange
from src.modules.identity.domain.entities.refresh_session import RefreshSession
from src.modules.identity.domain.entities.user import User
from src.modules.identity.domain.exceptions import (
    EmailAlreadyExistsError,
    InvalidCredentialsError,
    InvalidEmailChangeError,
    InvalidEmailError,
    InvalidPasswordError,
    LoginRateLimitExceededError,
    UserNotFoundError,
)
from src.modules.identity.domain.value_objects.email import Email
from src.modules.identity.domain.value_objects.password_hash import PasswordHash
from src.shared.domain import UserId
from src.shared.language import Language
from tests.unit.identity.fakes import (
    NOW,
    USER_ID,
    FakeClock,
    FakePasswordHasher,
    FakeSessions,
    FakeUnitOfWork,
    FakeUsers,
    refresh_session,
)

CURRENT = "the current passphrase"
NEW = "another long passphrase"
NEW_EMAIL = "new@example.com"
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


class FakeAccounts(FakeUsers):
    """The real repository finds nobody by an address that is still free."""

    async def get_by_email(self, email: Email) -> User | None:
        return self.user if self.user.email == email else None


class FakeEmailChanges:
    def __init__(self) -> None:
        self.change: EmailChange | None = None

    async def get_by_user_id(self, _user_id: UserId) -> EmailChange | None:
        return self.change

    async def get_by_token_hash(self, token_hash: str) -> EmailChange | None:
        found = self.change is not None and self.change.token_hash == token_hash
        return self.change if found else None

    async def save(self, change: EmailChange) -> None:
        self.change = change

    async def delete(self, _user_id: UserId) -> None:
        self.change = None


class BreachedPasswords:
    async def is_compromised(self, _password: str) -> bool:
        return True


def _messages(work: FakeUnitOfWork) -> list[EmailDeliveryMessage]:
    return [record["message"] for record in work.email_outbox.records.values()]


def _account(sessions: list[RefreshSession] | None = None, **adapters):
    created = NOW - timedelta(days=30)
    user = User.create(
        Email("player@example.com"),
        PasswordHash(f"hashed:{CURRENT}"),
        user_id=USER_ID,
        created_at=created,
    )
    user.verify_email(at=created)
    work = FakeUnitOfWork(FakeAccounts(user), FakeSessions(sessions or []))
    work.email_changes = FakeEmailChanges()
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
    assert account.user.email == Email("player@example.com")
    assert account.user.password_changed_at is None
    assert account.pending_email is None

    work.users.user = None
    with pytest.raises(UserNotFoundError):
        asyncio.run(service.get_account(USER_ID))


def test_change_password_ends_every_session_and_tells_the_owner() -> None:
    session = refresh_session("here")
    throttle = FakeThrottle()
    service, work = _account([session], account_login_throttle=throttle)

    asyncio.run(service.change_password(USER_ID, CURRENT, NEW, IP))

    assert work.users.user.password_hash == PasswordHash(f"hashed:{NEW}")
    assert work.users.user.password_changed_at == NOW
    assert work.sessions.by_id[session.id].revoked_at is not None
    work.password_reset_tokens.invalidate_active_for_user.assert_awaited_once_with(
        USER_ID, at=NOW
    )
    [message] = _messages(work)
    assert message.recipient == "player@example.com"
    assert "https://cubiland.example/forgot-password" in message.body
    assert NEW not in message.body
    assert throttle.calls == ["clear"]


def test_new_password_stops_a_change_of_the_email() -> None:
    service, work = _account()
    asyncio.run(service.request_email_change(USER_ID, NEW_EMAIL, CURRENT, IP))

    asyncio.run(service.change_password(USER_ID, CURRENT, NEW, IP))

    assert work.email_changes.change is None


def test_change_password_needs_the_current_password() -> None:
    session = refresh_session("here")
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

    _change_password_meanwhile(work)

    with pytest.raises(InvalidCredentialsError):
        asyncio.run(service.change_password(USER_ID, CURRENT, NEW, IP))

    assert work.users.user.password_hash == PasswordHash("hashed:from another device")


def test_email_change_is_refused_when_another_device_changed_the_password() -> None:
    service, work = _account()
    _change_password_meanwhile(work)

    with pytest.raises(InvalidCredentialsError):
        asyncio.run(service.request_email_change(USER_ID, NEW_EMAIL, CURRENT, IP))

    assert work.email_changes.change is None
    assert _messages(work) == []


def test_account_is_deleted_only_with_its_password() -> None:
    service, work = _account()
    work.users.delete = AsyncMock()

    with pytest.raises(InvalidCredentialsError):
        asyncio.run(service.delete_account(USER_ID, "a wrong passphrase", IP))
    work.users.delete.assert_not_awaited()

    asyncio.run(service.delete_account(USER_ID, CURRENT, IP))
    work.users.delete.assert_awaited_once_with(USER_ID)


def test_subscription_is_ended_before_the_account_is_deleted() -> None:
    steps = Mock()
    steps.end = AsyncMock()
    steps.delete = AsyncMock()
    service, work = _account(subscriptions=steps)
    work.users.delete = steps.delete

    with pytest.raises(InvalidCredentialsError):
        asyncio.run(service.delete_account(USER_ID, "a wrong passphrase", IP))
    steps.end.assert_not_awaited()

    asyncio.run(service.delete_account(USER_ID, CURRENT, IP))
    assert steps.mock_calls == [call.end(USER_ID), call.delete(USER_ID)]


def test_account_is_kept_while_its_subscription_cannot_be_ended() -> None:
    subscriptions = Mock(end=AsyncMock(side_effect=SubscriptionNotEndedError))
    service, work = _account(subscriptions=subscriptions)
    work.users.delete = AsyncMock()

    with pytest.raises(SubscriptionNotEndedError):
        asyncio.run(service.delete_account(USER_ID, CURRENT, IP))

    work.users.delete.assert_not_awaited()


def test_account_is_kept_when_another_device_changed_the_password() -> None:
    service, work = _account()
    work.users.delete = AsyncMock()
    _change_password_meanwhile(work)

    with pytest.raises(InvalidCredentialsError):
        asyncio.run(service.delete_account(USER_ID, CURRENT, IP))

    work.users.delete.assert_not_awaited()


def _change_password_meanwhile(work) -> None:
    """Change it between the check of the password and the lock on the account."""

    async def changed_meanwhile(_user_id):
        work.users.user = User.create(
            Email("player@example.com"),
            PasswordHash("hashed:from another device"),
            user_id=USER_ID,
            created_at=NOW,
        )
        return work.users.user

    work.users.get_by_id_for_update = changed_meanwhile


def test_password_changed_email_names_the_moment() -> None:
    texts = account_emails_in(Language.ENGLISH, "https://cubiland.example")
    email = texts.password_changed(datetime(2026, 12, 5, 7, 4, tzinfo=UTC))

    assert "on 5 December 2026 at 07:04 UTC" in email.body


def _requested(**adapters):
    """An account that has asked for a new address, and the token of its link."""
    service, work = _account(**adapters)
    asyncio.run(service.request_email_change(USER_ID, NEW_EMAIL, CURRENT, IP))
    link = re.search(r"/confirm-email\?token=(\S+)", _messages(work)[-1].body)
    assert link is not None
    return service, work, link[1]


def test_new_email_is_used_only_after_its_link_was_opened() -> None:
    service, work, token = _requested()

    [request] = _messages(work)
    assert request.recipient == NEW_EMAIL
    assert token not in repr(work.email_changes.change)
    account = asyncio.run(service.get_account(USER_ID))
    assert account.user.email == Email("player@example.com")
    assert account.pending_email == Email(NEW_EMAIL)

    asyncio.run(service.confirm_email_change(token))

    account = asyncio.run(service.get_account(USER_ID))
    assert account.user.email == Email(NEW_EMAIL)
    assert account.pending_email is None
    work.password_reset_tokens.invalidate_active_for_user.assert_awaited_once_with(
        USER_ID, at=NOW
    )
    notice = _messages(work)[-1]
    assert notice.recipient == "player@example.com"
    assert NEW_EMAIL in notice.body

    with pytest.raises(InvalidEmailChangeError):
        asyncio.run(service.confirm_email_change(token))


def test_only_the_last_link_changes_the_email() -> None:
    service, work, first = _requested()
    asyncio.run(service.request_email_change(USER_ID, "last@example.com", CURRENT, IP))

    with pytest.raises(InvalidEmailChangeError):
        asyncio.run(service.confirm_email_change(first))

    assert work.users.user.email == Email("player@example.com")


def test_expired_link_does_not_change_the_email() -> None:
    service, work, token = _requested()
    service._clock = lambda: NOW + timedelta(hours=24)

    with pytest.raises(InvalidEmailChangeError):
        asyncio.run(service.confirm_email_change(token))

    assert asyncio.run(service.get_account(USER_ID)).pending_email is None
    assert work.users.user.email == Email("player@example.com")


@pytest.mark.parametrize(
    ("new_email", "password", "error"),
    [
        (NEW_EMAIL, "a wrong passphrase", InvalidCredentialsError),
        ("not an address", CURRENT, InvalidEmailError),
        ("player@example.com", CURRENT, EmailAlreadyExistsError),
    ],
)
def test_email_change_is_refused_without_a_message(
    new_email: str, password: str, error: type[Exception]
) -> None:
    service, work = _account()

    with pytest.raises(error):
        asyncio.run(service.request_email_change(USER_ID, new_email, password, IP))

    assert work.email_changes.change is None
    assert _messages(work) == []


def test_link_does_not_take_an_address_that_belongs_to_someone_else_by_now() -> None:
    service, work, token = _requested()

    async def someone_else(_email: Email) -> User:
        return User.create(Email(NEW_EMAIL), PasswordHash("hash"), created_at=NOW)

    work.users.get_by_email = someone_else

    with pytest.raises(EmailAlreadyExistsError):
        asyncio.run(service.confirm_email_change(token))

    assert work.users.user.email == Email("player@example.com")
