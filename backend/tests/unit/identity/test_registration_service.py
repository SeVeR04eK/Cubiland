import asyncio
import hashlib
import re
from datetime import UTC, datetime, timedelta
from types import SimpleNamespace

import pytest

from src.modules.identity.application.account_emails import account_emails_in
from src.modules.identity.application.account_profiles import AccountProfile
from src.modules.identity.application.auth_service import AuthService
from src.modules.identity.application.exceptions import EmailDeliveryError
from src.modules.identity.application.registration_service import RegistrationService
from src.modules.identity.domain.entities.email_verification_token import (
    EmailVerificationToken,
)
from src.modules.identity.domain.entities.user import User
from src.modules.identity.domain.exceptions import (
    CompromisedPasswordCheckUnavailableError,
    InvalidEmailVerificationTokenError,
    InvalidPasswordError,
    UnverifiedUserError,
)
from src.modules.identity.domain.value_objects.email import Email
from src.modules.identity.domain.value_objects.password_hash import PasswordHash
from src.modules.identity.domain.value_objects.role import Role
from src.shared.language import Language
from tests.unit.identity.fakes import (
    NOW,
    USER_ID,
    CapturingEmailProvider,
    FakeAccessTokens,
    FakeClock,
    FakePasswordHasher,
    FakeProfiles,
    FakeRefreshTokens,
    FakeSessions,
    FakeUnitOfWork,
    RegistrationUsers,
)


def test_registration_creates_account_and_profile_in_one_transaction() -> None:
    users = RegistrationUsers()
    profiles = FakeProfiles()
    work = FakeUnitOfWork(users, FakeSessions([]), profiles)

    class RecordingProvider(CapturingEmailProvider):
        def __init__(self) -> None:
            super().__init__()
            self.commits_at_send = 0

        async def send(
            self,
            recipient: str,
            subject: str,
            body: str,
            unsubscribe_url: str | None = None,
        ) -> None:
            self.commits_at_send = work.commits
            await super().send(recipient, subject, body)

    provider = RecordingProvider()
    service = RegistrationService(
        unit_of_work=work,
        password_hasher=FakePasswordHasher(),
        clock=FakeClock(),
        email_provider=provider,
    )
    writes: list[tuple[int, str]] = []
    add_user = users.add
    create_profile = profiles.create_profile
    assign_role = users.assign_role
    add_token = work.email_verification_tokens.add
    add_outbox = work.email_outbox.add

    async def track_user(user) -> None:
        writes.append((work.transaction_number, "user"))
        await add_user(user)

    async def track_profile(user_id, username, display_name) -> AccountProfile:
        writes.append((work.transaction_number, "profile"))
        return await create_profile(user_id, username, display_name)

    async def track_role(user_id, role) -> None:
        writes.append((work.transaction_number, "role"))
        await assign_role(user_id, role)

    async def track_token(token) -> None:
        writes.append((work.transaction_number, "verification_token"))
        await add_token(token)

    async def track_outbox(message) -> None:
        writes.append((work.transaction_number, "outbox"))
        await add_outbox(message)

    users.add = track_user
    profiles.create_profile = track_profile
    users.assign_role = track_role
    work.email_verification_tokens.add = track_token
    work.email_outbox.add = track_outbox

    user, profile = asyncio.run(
        service.register(
            "player@example.com",
            "long passphrase",
            "player_one",
            "Player One",
        )
    )

    assert work.flushes == 1
    assert users.added == [user]
    assert profiles.added == [profile]
    assert profile == AccountProfile("player_one", "Player One")
    assert profiles.user_ids == {"player_one": user.id}
    assert users.assigned == [(user.id, Role.USER)]
    assert len(work.email_verification_tokens.records) == 1
    assert len(work.email_outbox.records) == 1
    assert provider.commits_at_send == 2
    assert len(provider.emails) == 1
    assert next(iter(work.email_outbox.records.values()))["status"] == "sent"
    assert [operation for _, operation in writes] == [
        "user",
        "profile",
        "role",
        "verification_token",
        "outbox",
    ]
    assert len({transaction for transaction, _ in writes}) == 1


@pytest.mark.anyio
async def test_resending_verification_delivers_synchronously_without_celery(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    from src.infrastructure.celery_app.celery import app

    existing_user = User.create(
        Email("player@example.com"),
        PasswordHash("hash"),
        user_id=USER_ID,
        created_at=NOW,
    )
    users = RegistrationUsers()
    users.user = existing_user
    work = FakeUnitOfWork(users, FakeSessions([]))
    original_token = EmailVerificationToken(
        hashlib.sha256(b"original-token").hexdigest(),
        USER_ID,
        NOW + timedelta(hours=8),
    )
    work.email_verification_tokens.records[original_token.token_hash] = original_token

    class BlockingProvider(CapturingEmailProvider):
        def __init__(self) -> None:
            super().__init__()
            self.started = asyncio.Event()
            self.release = asyncio.Event()
            self.completed = False
            self.commits_at_send = 0

        async def send(
            self,
            recipient: str,
            subject: str,
            body: str,
            unsubscribe_url: str | None = None,
        ) -> None:
            self.commits_at_send = work.commits
            self.started.set()
            await self.release.wait()
            await super().send(recipient, subject, body)
            self.completed = True

    provider = BlockingProvider()

    def fail_if_scheduled(*_args, **_kwargs) -> None:
        raise AssertionError("Resend must deliver directly, not schedule a task.")

    monkeypatch.setattr(app, "send_task", fail_if_scheduled)
    service = RegistrationService(
        unit_of_work=work,
        password_hasher=FakePasswordHasher(),
        clock=FakeClock(),
        email_provider=provider,
    )

    operation = asyncio.create_task(service.resend_verification("player@example.com"))
    await provider.started.wait()
    assert not operation.done()
    assert provider.emails == []
    provider.release.set()
    message_id = await operation

    assert users.added == []
    assert message_id is not None
    assert len(work.email_verification_tokens.records) == 2
    assert (
        work.email_verification_tokens.records[original_token.token_hash].consumed_at
        == NOW
    )
    assert work.email_verification_tokens.records[
        original_token.token_hash
    ].expires_at == NOW + timedelta(hours=8)
    fresh_token = next(
        token
        for token_hash, token in work.email_verification_tokens.records.items()
        if token_hash != original_token.token_hash
    )
    assert fresh_token.expires_at == NOW + timedelta(hours=24)
    assert len(provider.emails) == 1
    resend_body = provider.emails[0][2]
    resend_match = re.search(r"/verify-email\?token=([^\s&]+)", resend_body)
    assert resend_match is not None
    texts = account_emails_in(Language.ENGLISH, "http://localhost:3000")
    assert resend_body == texts.verify_email(resend_match.group(1)).body
    assert (
        fresh_token.token_hash
        == hashlib.sha256(resend_match.group(1).encode()).hexdigest()
    )
    assert "POST " not in resend_body
    assert provider.completed
    assert provider.commits_at_send == 2
    assert work.email_outbox.records[message_id]["status"] == "sent"


@pytest.mark.anyio
async def test_resend_provider_failure_persists_retryable_outbox_state() -> None:
    existing_user = User.create(
        Email("player@example.com"),
        PasswordHash("hash"),
        user_id=USER_ID,
        created_at=NOW,
    )
    users = RegistrationUsers()
    users.user = existing_user
    work = FakeUnitOfWork(users, FakeSessions([]))

    class FailingProvider:
        async def send(
            self,
            recipient: str,
            subject: str,
            body: str,
            unsubscribe_url: str | None = None,
        ) -> None:
            raise EmailDeliveryError(error_code="provider_unavailable")

    service = RegistrationService(
        unit_of_work=work,
        password_hasher=FakePasswordHasher(),
        clock=FakeClock(),
        email_provider=FailingProvider(),
    )

    with pytest.raises(EmailDeliveryError) as error:
        await service.resend_verification("player@example.com")

    assert error.value.error_code == "provider_unavailable"
    assert len(work.email_verification_tokens.records) == 1
    record = next(iter(work.email_outbox.records.values()))
    assert record["status"] == "pending"
    assert record["attempt_count"] == 1


def test_registration_token_verifies_account_and_cannot_be_reused() -> None:
    users = RegistrationUsers()
    emails = CapturingEmailProvider()
    work = FakeUnitOfWork(users, FakeSessions([]), FakeProfiles())
    service = AuthService(
        unit_of_work=work,
        password_hasher=FakePasswordHasher(),
        token_service=FakeAccessTokens(),
        refresh_token_service=FakeRefreshTokens(),
        config=SimpleNamespace(
            access_token_lifetime=timedelta(minutes=15),
            refresh_token_lifetime=timedelta(days=30),
        ),
        clock=SimpleNamespace(now=lambda: datetime.now(UTC)),
    )
    registration = RegistrationService(
        unit_of_work=work,
        password_hasher=FakePasswordHasher(),
        clock=SimpleNamespace(now=lambda: datetime.now(UTC)),
        email_provider=emails,
    )

    user, _profile = asyncio.run(
        registration.register(
            "player@example.com",
            "long passphrase",
            "player_one",
            None,
        )
    )
    assert not user.is_verified
    with pytest.raises(UnverifiedUserError):
        asyncio.run(service.login("player@example.com", "long passphrase", "127.0.0.1"))

    body = emails.emails[0][2]
    assert "http://localhost:3000/verify-email?token=" in body
    assert "Verify my email" in body
    assert "POST " not in body
    assert "JSON body" not in body
    token_match = re.search(r"/verify-email\?token=([^\s&]+)", body)
    assert token_match is not None
    token = token_match.group(1)
    asyncio.run(registration.verify_email(token))
    assert user.is_verified
    asyncio.run(service.login("player@example.com", "long passphrase", "127.0.0.1"))

    with pytest.raises(InvalidEmailVerificationTokenError):
        asyncio.run(registration.verify_email(token))


def test_expired_email_verification_token_is_rejected() -> None:
    users = RegistrationUsers()
    work = FakeUnitOfWork(users, FakeSessions([]), FakeProfiles())
    service = RegistrationService(
        unit_of_work=work,
        password_hasher=FakePasswordHasher(),
        clock=SimpleNamespace(now=lambda: datetime.now(UTC)),
        email_provider=CapturingEmailProvider(),
    )
    user, _profile = asyncio.run(
        service.register(
            "player@example.com",
            "long passphrase",
            "player_one",
            None,
        )
    )
    expired_raw_token = "expired-verification-token"
    token = EmailVerificationToken(
        hashlib.sha256(expired_raw_token.encode("utf-8")).hexdigest(),
        user.id,
        datetime.now(UTC) - timedelta(seconds=1),
    )
    work.email_verification_tokens.records[token.token_hash] = token

    with pytest.raises(InvalidEmailVerificationTokenError):
        asyncio.run(service.verify_email(expired_raw_token))


class CompromisedChecker:
    def __init__(self, compromised: bool) -> None:
        self.compromised = compromised

    async def is_compromised(self, _password: str) -> bool:
        return self.compromised


def test_registration_rejects_known_compromised_password_before_create() -> None:
    users = RegistrationUsers()
    work = FakeUnitOfWork(users, FakeSessions([]), FakeProfiles())
    service = RegistrationService(
        unit_of_work=work,
        password_hasher=FakePasswordHasher(),
        clock=FakeClock(),
        email_provider=CapturingEmailProvider(),
        compromised_password_checker=CompromisedChecker(compromised=True),
    )

    with pytest.raises(InvalidPasswordError):
        asyncio.run(
            service.register(
                "player@example.com",
                "known breach password",
                "player_one",
                None,
            )
        )

    assert users.added == []
    assert work.commits == 0


class UnavailableCompromisedChecker:
    async def is_compromised(self, _password: str) -> bool:
        raise CompromisedPasswordCheckUnavailableError()


def test_registration_fails_closed_when_compromise_provider_is_unavailable() -> None:
    users = RegistrationUsers()
    work = FakeUnitOfWork(users, FakeSessions([]), FakeProfiles())
    service = RegistrationService(
        unit_of_work=work,
        password_hasher=FakePasswordHasher(),
        clock=FakeClock(),
        email_provider=CapturingEmailProvider(),
        compromised_password_checker=UnavailableCompromisedChecker(),
    )

    with pytest.raises(CompromisedPasswordCheckUnavailableError):
        asyncio.run(
            service.register(
                "player@example.com",
                "secure passphrase",
                "player_one",
                None,
            )
        )

    assert users.added == []
    assert work.commits == 0
