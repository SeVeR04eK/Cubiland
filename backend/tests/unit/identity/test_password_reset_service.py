from __future__ import annotations

import hashlib
from contextlib import asynccontextmanager
from datetime import UTC, datetime, timedelta
from types import SimpleNamespace
from unittest.mock import AsyncMock
from urllib.parse import parse_qs, urlsplit

import pytest

from src.modules.identity.application.auth_service import IdentityAuthService
from src.modules.identity.application.email_outbox import EmailDeliveryMessage
from src.modules.identity.application.exceptions import (
    PasswordResetOutboxPersistenceError,
)
from src.modules.identity.domain.entities.password_reset_token import (
    PasswordResetToken,
)
from src.modules.identity.domain.entities.user import User
from src.modules.identity.domain.exceptions import (
    InvalidPasswordError,
)
from src.modules.identity.domain.value_objects.email import Email
from src.modules.identity.domain.value_objects.password_hash import PasswordHash
from src.shared.domain import UserId

NOW = datetime(2026, 12, 8, 12, 0, tzinfo=UTC)


class FakeClock:
    def now(self) -> datetime:
        return NOW


class FakePasswordHasher:
    def __init__(self) -> None:
        self.hash_calls: list[str] = []
        self.transaction_states: list[bool] = []
        self.transaction_probe = lambda: False

    def hash(self, password: str) -> PasswordHash:
        self.hash_calls.append(password)
        self.transaction_states.append(self.transaction_probe())
        return PasswordHash(f"hashed:{password}")

    def verify(self, _password: str, _password_hash: PasswordHash) -> bool:
        return False

    def needs_rehash(self, _password_hash: PasswordHash) -> bool:
        return False


class FakeUsers:
    def __init__(self, user: User | None) -> None:
        self.user = user
        self.locked_user_ids: list[UserId] = []
        self.updated: list[User] = []

    async def get_by_email_for_update(self, email: Email) -> User | None:
        if self.user is not None and self.user.email == email:
            return self.user
        return None

    async def get_by_id_for_update(self, user_id: UserId) -> User | None:
        self.locked_user_ids.append(user_id)
        if self.user is not None and self.user.id == user_id:
            return self.user
        return None

    async def update(self, user: User) -> None:
        self.updated.append(user)
        self.user = user


class FakePasswordResetTokens:
    def __init__(self) -> None:
        self.records: dict[str, PasswordResetToken] = {}
        self.invalidated: list[UserId] = []

    async def get_by_token_hash(self, token_hash: str) -> PasswordResetToken | None:
        return self.records.get(token_hash)

    async def add(self, token: PasswordResetToken) -> None:
        self.records[token.token_hash] = token

    async def invalidate_active_for_user(
        self,
        user_id: UserId,
        *,
        at: datetime,
    ) -> None:
        self.invalidated.append(user_id)
        for token in self.records.values():
            if token.user_id == user_id and token.is_usable(at=at):
                token.consume(at=at)

    async def consume(self, token: PasswordResetToken, *, at: datetime) -> bool:
        current = self.records.get(token.token_hash)
        if current is None or current.is_consumed:
            return False
        current.consume(at=at)
        return True


class FakeEmailOutbox:
    def __init__(self) -> None:
        self.messages: list[EmailDeliveryMessage] = []

    async def add(self, message: EmailDeliveryMessage) -> None:
        self.messages.append(message)


class FakeCompromisedPasswordChecker:
    def __init__(self, work: FakeUnitOfWork) -> None:
        self.work = work
        self.calls: list[str] = []
        self.transaction_states: list[bool] = []

    async def is_compromised(self, password: str) -> bool:
        self.calls.append(password)
        self.transaction_states.append(self.work.transaction_active)
        return False


class FakeSessions:
    def __init__(self) -> None:
        self.revoked_users: list[UserId] = []

    async def revoke_user_sessions(self, user_id: UserId) -> int:
        self.revoked_users.append(user_id)
        return 1


class FakeUnitOfWork:
    def __init__(self, user: User | None = None) -> None:
        self.users = FakeUsers(user)
        self.password_reset_tokens = FakePasswordResetTokens()
        self.email_changes = AsyncMock()
        self.email_outbox = FakeEmailOutbox()
        self.sessions = FakeSessions()
        self.transaction_active = False
        self.flush_failure: Exception | None = None

    async def flush(self) -> None:
        if self.flush_failure is not None:
            raise self.flush_failure

    @asynccontextmanager
    async def transaction(self):
        self.transaction_active = True
        try:
            yield self
        finally:
            self.transaction_active = False


def create_service(
    user: User | None = None,
    reset_lifetime: timedelta = timedelta(minutes=15),
    compromised_password_checker: FakeCompromisedPasswordChecker | None = None,
) -> tuple[IdentityAuthService, FakeUnitOfWork]:
    unit_of_work = FakeUnitOfWork(user)
    password_hasher = FakePasswordHasher()
    password_hasher.transaction_probe = lambda: unit_of_work.transaction_active
    if compromised_password_checker is not None:
        compromised_password_checker.work = unit_of_work
    service = IdentityAuthService(
        unit_of_work=unit_of_work,
        password_hasher=password_hasher,
        token_service=SimpleNamespace(),
        refresh_token_service=SimpleNamespace(),
        config=SimpleNamespace(
            access_token_lifetime=timedelta(minutes=15),
            refresh_token_lifetime=timedelta(days=30),
            password_reset_token_lifetime=reset_lifetime,
        ),
        clock=FakeClock(),
        frontend_url="https://frontend.example.test/",
        compromised_password_checker=compromised_password_checker,
    )
    return service, unit_of_work


def create_user() -> User:
    return User.create(
        Email("player@example.test"),
        PasswordHash("old-password-hash"),
        user_id=UserId.new(),
        created_at=NOW,
    )


def extract_reset_url(message: EmailDeliveryMessage) -> str:
    return next(
        line for line in message.body.splitlines() if line.startswith("https://")
    )


@pytest.mark.anyio
async def test_password_reset_request_stores_digest_and_enqueues_email() -> None:
    user = create_user()
    service, work = create_service(user, reset_lifetime=timedelta(minutes=23))

    await service.request_password_reset(user.email.value)

    assert len(work.password_reset_tokens.records) == 1
    token = next(iter(work.password_reset_tokens.records.values()))
    message = work.email_outbox.messages[0]
    reset_url = extract_reset_url(message)
    parsed_url = urlsplit(reset_url)
    raw_token = parse_qs(parsed_url.query)["token"][0]
    assert token.token_hash == hashlib.sha256(raw_token.encode()).hexdigest()
    assert raw_token != token.token_hash
    assert raw_token not in repr(message)
    assert reset_url.startswith("https://frontend.example.test/reset-password?")
    assert parsed_url.path == "/reset-password"
    assert token.user_id == user.id
    assert token.expires_at == NOW + timedelta(minutes=23)
    assert message.recipient == user.email.value
    assert message.user_id == user.id.value
    assert "expires in 23 minutes" in message.body
    assert "your Cubiland account" in message.body
    assert "POST " not in message.body
    assert "JSON body" not in message.body


@pytest.mark.anyio
async def test_unknown_email_creates_no_reset_token_or_outbox_message() -> None:
    service, work = create_service()

    await service.request_password_reset("unknown@example.test")

    assert work.password_reset_tokens.records == {}
    assert work.email_outbox.messages == []


@pytest.mark.anyio
async def test_outbox_persistence_failure_raises_generic_application_error() -> None:
    user = create_user()
    service, work = create_service(user)
    work.flush_failure = RuntimeError("database detail")

    with pytest.raises(PasswordResetOutboxPersistenceError) as error:
        await service.request_password_reset(user.email.value)

    assert str(error.value) == ""
    assert isinstance(error.value.__cause__, RuntimeError)


@pytest.mark.anyio
async def test_repeated_reset_request_invalidates_previous_active_token() -> None:
    user = create_user()
    service, work = create_service(user)

    await service.request_password_reset(user.email.value)
    previous = next(iter(work.password_reset_tokens.records.values()))
    await service.request_password_reset(user.email.value)

    assert previous.consumed_at == NOW
    assert len(work.password_reset_tokens.records) == 2
    assert (
        sum(
            token.is_usable(at=NOW)
            for token in work.password_reset_tokens.records.values()
        )
        == 1
    )
    assert len(work.email_outbox.messages) == 2


@pytest.mark.anyio
async def test_password_reset_updates_password_consumes_token_and_revokes_sessions() -> (
    None
):
    user = create_user()
    service, work = create_service(user)
    raw_token = "one-time-reset-token"
    token = PasswordResetToken.create(
        hashlib.sha256(raw_token.encode()).hexdigest(),
        user.id,
        NOW + timedelta(minutes=15),
        created_at=NOW,
    )
    await work.password_reset_tokens.add(token)

    reset = await service.reset_password(raw_token, "a better passphrase")

    assert reset is True
    assert token.consumed_at == NOW
    assert user.password_hash == PasswordHash("hashed:a better passphrase")
    assert work.users.updated == [user]
    # Someone who knew the old password may have asked for another address.
    work.email_changes.delete.assert_awaited_once_with(user.id)
    assert work.sessions.revoked_users == [user.id]
    assert work.users.locked_user_ids == [user.id]


@pytest.mark.anyio
async def test_expired_consumed_and_invalid_tokens_are_rejected() -> None:
    user = create_user()
    checker = FakeCompromisedPasswordChecker(FakeUnitOfWork())
    service, work = create_service(user, compromised_password_checker=checker)
    expired = PasswordResetToken.create(
        hashlib.sha256(b"expired-token").hexdigest(),
        user.id,
        NOW - timedelta(seconds=1),
        created_at=NOW - timedelta(minutes=16),
    )
    consumed = PasswordResetToken.create(
        hashlib.sha256(b"consumed-token").hexdigest(),
        user.id,
        NOW + timedelta(minutes=15),
        created_at=NOW - timedelta(minutes=1),
    )
    consumed.consume(at=NOW - timedelta(seconds=1))
    await work.password_reset_tokens.add(expired)
    await work.password_reset_tokens.add(consumed)

    assert await service.reset_password("expired-token", "a better passphrase") is False
    assert (
        await service.reset_password("consumed-token", "a better passphrase") is False
    )
    assert await service.reset_password("unknown-token", "a better passphrase") is False
    assert work.sessions.revoked_users == []
    assert checker.calls == []
    assert service._password_hasher.hash_calls == []


@pytest.mark.anyio
async def test_invalid_new_password_does_not_consume_token_or_revoke_sessions() -> None:
    user = create_user()
    service, work = create_service(user)
    raw_token = "valid-reset-token"
    token = PasswordResetToken.create(
        hashlib.sha256(raw_token.encode()).hexdigest(),
        user.id,
        NOW + timedelta(minutes=15),
        created_at=NOW,
    )
    await work.password_reset_tokens.add(token)

    with pytest.raises(InvalidPasswordError):
        await service.reset_password(raw_token, "password")

    assert token.consumed_at is None
    assert work.sessions.revoked_users == []


@pytest.mark.anyio
async def test_valid_reset_checks_and_hashes_password_outside_transactions() -> None:
    user = create_user()
    checker = FakeCompromisedPasswordChecker(FakeUnitOfWork())
    service, work = create_service(user, compromised_password_checker=checker)
    raw_token = "valid-reset-token-outside-locks"
    token = PasswordResetToken.create(
        hashlib.sha256(raw_token.encode()).hexdigest(),
        user.id,
        NOW + timedelta(minutes=15),
        created_at=NOW,
    )
    await work.password_reset_tokens.add(token)

    assert await service.reset_password(raw_token, "a better passphrase")

    assert checker.calls == ["a better passphrase"]
    assert checker.transaction_states == [False]
    assert service._password_hasher.transaction_states == [False]
    assert work.sessions.revoked_users == [user.id]
