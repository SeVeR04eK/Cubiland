import asyncio
import re
from datetime import timedelta
from types import SimpleNamespace
from uuid import uuid4

import pytest
import structlog
from cryptography.fernet import Fernet
from structlog.testing import capture_logs

from src.modules.identity.application import email_delivery as email_delivery_module
from src.modules.identity.application.email_delivery import EmailOutboxDispatcher
from src.modules.identity.application.email_outbox import EmailDeliveryMessage
from src.modules.identity.application.exceptions import (
    EmailDeliveryError,
    EmailOutboxPayloadDecryptionError,
    PermanentEmailDeliveryError,
)
from src.modules.identity.application.registration_service import RegistrationService
from src.modules.identity.infrastructure.email_outbox_repository import (
    SqlAlchemyEmailOutboxRepository,
)
from src.modules.identity.infrastructure.models import EmailOutboxModel
from tests.unit.identity.fakes import (
    NOW,
    USER_ID,
    CapturingEmailProvider,
    FakeClock,
    FakeEmailOutbox,
    FakePasswordHasher,
    FakeProfiles,
    FakeSessions,
    FakeUnitOfWork,
    RegistrationUsers,
)


def test_email_batch_continues_after_payload_decryption_failure(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    first_id = uuid4()
    second_id = uuid4()
    third_id = uuid4()

    class DecryptionFailureOutbox(FakeEmailOutbox):
        async def list_pending_ids(self, limit: int, *, at):
            return [first_id, second_id, third_id][:limit]

        async def claim(self, message_id, *, at, lease, lease_token):
            if message_id == first_id:
                record = self.records[message_id]
                record["status"] = "processing"
                record["lease_token"] = lease_token
                record["lease_expires_at"] = at + lease
                record["attempt_count"] += 1
                raise EmailOutboxPayloadDecryptionError()
            return await super().claim(
                message_id,
                at=at,
                lease=lease,
                lease_token=lease_token,
            )

    work = FakeUnitOfWork(RegistrationUsers(), FakeSessions([]))
    outbox = DecryptionFailureOutbox()
    work.email_outbox = outbox

    def message_record(message_id, recipient):
        return {
            "message": EmailDeliveryMessage(
                id=message_id,
                user_id=USER_ID.value,
                recipient=recipient,
                subject="Verify",
                body="token",
            ),
            "last_attempt_at": None,
            "sent_at": None,
            "attempt_count": 0,
            "status": "pending",
            "available_at": NOW,
            "lease_token": None,
            "lease_expires_at": None,
            "failed_at": None,
        }

    outbox.records[first_id] = message_record(first_id, "corrupt@example.com")
    outbox.records[second_id] = message_record(second_id, "failed@example.com")
    outbox.records[third_id] = message_record(third_id, "healthy@example.com")

    class PartialProvider:
        def __init__(self) -> None:
            self.attempted: list[str] = []
            self.delivered: list[str] = []

        async def send(
            self,
            recipient: str,
            subject: str,
            body: str,
            unsubscribe_url: str | None = None,
        ) -> None:
            self.attempted.append(recipient)
            if recipient == "failed@example.com":
                raise EmailDeliveryError()
            self.delivered.append(recipient)

    provider = PartialProvider()
    dispatcher = EmailOutboxDispatcher(work, provider, FakeClock())

    with capture_logs() as events:
        monkeypatch.setattr(
            email_delivery_module,
            "logger",
            structlog.get_logger("identity.email"),
        )
        with pytest.raises(EmailDeliveryError):
            asyncio.run(dispatcher.deliver_pending())

    assert provider.attempted == ["failed@example.com", "healthy@example.com"]
    assert provider.delivered == ["healthy@example.com"]
    assert outbox.records[second_id]["sent_at"] is None
    assert outbox.records[second_id]["last_attempt_at"] == NOW
    assert outbox.records[third_id]["sent_at"] == NOW
    assert outbox.records[third_id]["last_attempt_at"] == NOW
    assert any(
        event["event"] == "email_outbox_payload_decryption_failed"
        and event["outbox_id"] == str(first_id)
        for event in events
    )


def test_email_outbox_malformed_decrypted_payload_raises_specific_error() -> None:
    cipher = Fernet(Fernet.generate_key())
    repository = SqlAlchemyEmailOutboxRepository(SimpleNamespace())
    repository._fernet = cipher
    model = EmailOutboxModel(
        id=uuid4(),
        user_id=USER_ID.value,
        encrypted_payload=cipher.encrypt(
            b'{"recipient":42,"subject":"Verify","body":"token"}'
        ).decode("ascii"),
    )

    with pytest.raises(EmailOutboxPayloadDecryptionError):
        repository._decrypt(model)


def test_failed_email_delivery_preserves_outbox_for_retry() -> None:
    class FlakyProvider(CapturingEmailProvider):
        fail = True

        async def send(
            self,
            recipient: str,
            subject: str,
            body: str,
            unsubscribe_url: str | None = None,
        ) -> None:
            if self.fail:
                raise EmailDeliveryError("provider response must remain private")
            await super().send(recipient, subject, body)

    users = RegistrationUsers()
    emails = FlakyProvider()
    work = FakeUnitOfWork(users, FakeSessions([]), FakeProfiles())
    service = RegistrationService(
        unit_of_work=work,
        password_hasher=FakePasswordHasher(),
        clock=FakeClock(),
        email_provider=emails,
    )

    with pytest.raises(EmailDeliveryError):
        asyncio.run(
            service.register(
                "retry@example.com",
                "long passphrase",
                "retry_player",
                None,
            )
        )

    assert users.user is not None
    assert not users.user.is_verified
    assert len(work.email_verification_tokens.records) == 1
    outbox_id, outbox_record = next(iter(work.email_outbox.records.items()))
    original_message = outbox_record["message"]
    original_token = re.search(r"/verify-email\?token=([^\s&]+)", original_message.body)
    assert original_token is not None
    assert outbox_record["sent_at"] is None

    outbox_record["last_attempt_at"] = None
    outbox_record["available_at"] = NOW
    emails.fail = False
    dispatcher = EmailOutboxDispatcher(work, emails, FakeClock())
    delivered = asyncio.run(dispatcher.deliver(outbox_id))

    assert delivered is True
    assert emails.emails == [
        (
            original_message.recipient,
            original_message.subject,
            original_message.body,
        )
    ]
    assert outbox_record["sent_at"] is not None


def test_email_outbox_persists_bounded_exponential_retries() -> None:
    message_id = uuid4()
    work = FakeUnitOfWork(RegistrationUsers(), FakeSessions([]))
    message = EmailDeliveryMessage(
        message_id,
        USER_ID.value,
        "retry@example.test",
        "Verify",
        "encrypted token payload",
    )
    asyncio.run(work.email_outbox.add(message))
    current_time = [NOW]

    class AlwaysFailingProvider:
        async def send(
            self,
            recipient: str,
            subject: str,
            body: str,
            unsubscribe_url: str | None = None,
        ) -> None:
            raise EmailDeliveryError()

    clock = SimpleNamespace(now=lambda: current_time[0])
    dispatcher = EmailOutboxDispatcher(work, AlwaysFailingProvider(), clock)
    observed_delays = []

    for expected_attempt in range(1, 6):
        with pytest.raises(EmailDeliveryError):
            asyncio.run(dispatcher.deliver(message_id))
        record = work.email_outbox.records[message_id]
        assert record["attempt_count"] == expected_attempt
        if expected_attempt < 5:
            next_attempt_at = record["available_at"]
            observed_delays.append(next_attempt_at - current_time[0])
            current_time[0] = next_attempt_at

    record = work.email_outbox.records[message_id]
    assert record["status"] == "failed"
    assert record["failed_at"] == current_time[0]
    assert observed_delays == [
        timedelta(seconds=30),
        timedelta(minutes=1),
        timedelta(minutes=2),
        timedelta(minutes=4),
    ]


def test_permanent_email_failure_is_not_retried() -> None:
    message_id = uuid4()
    work = FakeUnitOfWork(RegistrationUsers(), FakeSessions([]))
    asyncio.run(
        work.email_outbox.add(
            EmailDeliveryMessage(
                message_id,
                USER_ID.value,
                "permanent@example.test",
                "Verify",
                "encrypted token payload",
            )
        )
    )

    class RejectedProvider:
        async def send(
            self,
            recipient: str,
            subject: str,
            body: str,
            unsubscribe_url: str | None = None,
        ) -> None:
            raise PermanentEmailDeliveryError(error_code="provider_http_400")

    dispatcher = EmailOutboxDispatcher(work, RejectedProvider(), FakeClock())
    with pytest.raises(PermanentEmailDeliveryError):
        asyncio.run(dispatcher.deliver(message_id))

    record = work.email_outbox.records[message_id]
    assert record["status"] == "failed"
    assert record["attempt_count"] == 1
    assert record["last_error_code"] == "provider_http_400"


def test_unexpected_provider_exception_is_persisted_for_retry() -> None:
    message_id = uuid4()
    work = FakeUnitOfWork(RegistrationUsers(), FakeSessions([]))
    asyncio.run(
        work.email_outbox.add(
            EmailDeliveryMessage(
                message_id,
                USER_ID.value,
                "unexpected@example.test",
                "Verify",
                "encrypted token payload",
            )
        )
    )

    class UnexpectedProvider:
        async def send(
            self,
            recipient: str,
            subject: str,
            body: str,
            unsubscribe_url: str | None = None,
        ) -> None:
            raise RuntimeError("provider response included secret data")

    dispatcher = EmailOutboxDispatcher(work, UnexpectedProvider(), FakeClock())
    with pytest.raises(EmailDeliveryError) as error:
        asyncio.run(dispatcher.deliver(message_id))

    assert error.value.error_code == "unexpected_provider_error"
    record = work.email_outbox.records[message_id]
    assert record["status"] == "pending"
    assert record["attempt_count"] == 1
    assert record["last_error_code"] == "unexpected_provider_error"
