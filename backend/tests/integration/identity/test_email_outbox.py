import asyncio
import hashlib
from datetime import UTC, datetime, timedelta
from types import SimpleNamespace
from unittest.mock import AsyncMock
from uuid import UUID, uuid4

import pytest
from sqlalchemy.ext.asyncio import (
    AsyncEngine,
    AsyncSession,
    async_sessionmaker,
    create_async_engine,
)

from src.composition.identity import build_identity_unit_of_work
from src.core.config import settings
from src.modules.identity.application.email_delivery import EmailOutboxDispatcher
from tests.integration.identity.support import (
    CapturingEmailProvider,
    create_unverified_user,
)


@pytest.mark.anyio
async def test_concurrent_outbox_worker_claims_are_exclusive(
    isolated_session_factory: async_sessionmaker[AsyncSession],
) -> None:
    from src.modules.identity.application.email_outbox import EmailDeliveryMessage
    from src.modules.identity.infrastructure.email_outbox_repository import (
        SqlAlchemyEmailOutboxRepository,
    )

    user_id = await create_unverified_user(
        isolated_session_factory,
        "concurrent-outbox-claim@example.test",
    )
    message_id = uuid4()
    async with isolated_session_factory() as session:
        async with session.begin():
            await SqlAlchemyEmailOutboxRepository(session).add(
                EmailDeliveryMessage(
                    message_id,
                    user_id,
                    "concurrent-outbox-claim@example.test",
                    "Verify",
                    "payload",
                )
            )

    from src.modules.identity.infrastructure.models import EmailOutboxModel

    async with isolated_session_factory() as session:
        inserted = await session.get(EmailOutboxModel, message_id)
        assert inserted is not None
        now = max(datetime.now(UTC), inserted.available_at)

    first_claimed = asyncio.Event()
    release_first = asyncio.Event()

    async def claim_and_hold(lease_token: UUID, *, hold: bool) -> object:
        async with isolated_session_factory() as session:
            async with session.begin():
                claimed = await SqlAlchemyEmailOutboxRepository(session).claim(
                    message_id,
                    at=now + timedelta(seconds=1),
                    lease=timedelta(minutes=1),
                    lease_token=lease_token,
                )
                if hold:
                    first_claimed.set()
                    await release_first.wait()
                return claimed

    first_task = asyncio.create_task(claim_and_hold(uuid4(), hold=True))
    try:
        await asyncio.wait_for(first_claimed.wait(), timeout=5)
        second_result = await asyncio.wait_for(
            claim_and_hold(uuid4(), hold=False),
            timeout=5,
        )
    finally:
        release_first.set()
    first_result = await first_task

    assert first_result is not None
    assert second_result is None


@pytest.mark.anyio
async def test_expired_outbox_lease_at_attempt_limit_is_terminal(
    isolated_session_factory: async_sessionmaker[AsyncSession],
) -> None:
    from sqlalchemy import update

    from src.modules.identity.application.email_outbox import (
        MAX_EMAIL_DELIVERY_ATTEMPTS,
        EmailDeliveryMessage,
    )
    from src.modules.identity.infrastructure.email_outbox_repository import (
        SqlAlchemyEmailOutboxRepository,
    )
    from src.modules.identity.infrastructure.models import EmailOutboxModel

    user_id = await create_unverified_user(
        isolated_session_factory,
        "exhausted-outbox-lease@example.test",
    )
    message_id = uuid4()
    async with isolated_session_factory() as session:
        async with session.begin():
            await SqlAlchemyEmailOutboxRepository(session).add(
                EmailDeliveryMessage(
                    message_id,
                    user_id,
                    "exhausted-outbox-lease@example.test",
                    "Verify",
                    "payload",
                )
            )

    now = datetime.now(UTC)
    async with isolated_session_factory() as session:
        async with session.begin():
            await session.execute(
                update(EmailOutboxModel)
                .where(EmailOutboxModel.id == message_id)
                .values(
                    status="processing",
                    attempt_count=MAX_EMAIL_DELIVERY_ATTEMPTS,
                    lease_token=uuid4(),
                    lease_expires_at=now - timedelta(seconds=1),
                )
            )

    async with isolated_session_factory() as session:
        async with session.begin():
            repository = SqlAlchemyEmailOutboxRepository(session)
            assert await repository.list_pending_ids(10, at=now) == []
            assert (
                await repository.claim(
                    message_id,
                    at=now,
                    lease=timedelta(minutes=1),
                    lease_token=uuid4(),
                )
                is None
            )

    async with isolated_session_factory() as session:
        record = await session.get(EmailOutboxModel, message_id)
    assert record is not None
    assert record.status == "failed"
    assert record.failed_at == now
    assert record.last_error_code == "delivery_attempts_exhausted"
    assert record.lease_token is None
    assert record.lease_expires_at is None


@pytest.mark.anyio
async def test_duplicate_outbox_delivery_is_idempotent(
    isolated_session_factory: async_sessionmaker[AsyncSession],
) -> None:
    from src.modules.identity.application.email_outbox import EmailDeliveryMessage
    from src.modules.identity.infrastructure.email_outbox_repository import (
        SqlAlchemyEmailOutboxRepository,
    )
    from src.modules.identity.infrastructure.models import EmailOutboxModel

    user_id = await create_unverified_user(
        isolated_session_factory,
        "duplicate-outbox-delivery@example.test",
    )
    message_id = uuid4()
    async with isolated_session_factory() as session:
        async with session.begin():
            await SqlAlchemyEmailOutboxRepository(session).add(
                EmailDeliveryMessage(
                    message_id,
                    user_id,
                    "duplicate-outbox-delivery@example.test",
                    "Verify",
                    "payload",
                )
            )

    provider = CapturingEmailProvider()

    async def deliver() -> bool:
        async with isolated_session_factory() as session:
            dispatcher = EmailOutboxDispatcher(
                build_identity_unit_of_work(session),
                provider,
                SimpleNamespace(now=lambda: datetime.now(UTC)),
            )
            return await dispatcher.deliver(message_id)

    assert await deliver()
    assert not await deliver()
    assert len(provider.emails) == 1
    async with isolated_session_factory() as session:
        record = await session.get(EmailOutboxModel, message_id)
    assert record is not None and record.status == "sent"


@pytest.mark.anyio
async def test_pending_outbox_recovery_scan_publishes_message_ids(
    isolated_engine: AsyncEngine,
    isolated_session_factory: async_sessionmaker[AsyncSession],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    from importlib import import_module

    from sqlalchemy.pool import NullPool

    from src.infrastructure.celery_app import email_tasks
    from src.modules.identity.application.email_outbox import EmailDeliveryMessage
    from src.modules.identity.infrastructure.email_outbox_repository import (
        SqlAlchemyEmailOutboxRepository,
    )

    email = "outbox-recovery@example.test"
    user_id = await create_unverified_user(isolated_session_factory, email)
    message_id = uuid4()
    async with isolated_session_factory() as session:
        async with session.begin():
            await SqlAlchemyEmailOutboxRepository(session).add(
                EmailDeliveryMessage(
                    message_id,
                    user_id,
                    email,
                    "Verify",
                    "verification payload",
                )
            )

    published: list[tuple[str, list[str], str]] = []

    def capture_send_task(task_name: str, *, args: list[str], queue: str) -> None:
        published.append((task_name, args, queue))

    scan_engine = create_async_engine(isolated_engine.url, poolclass=NullPool)
    scan_session_factory = async_sessionmaker(
        scan_engine,
        class_=AsyncSession,
        autoflush=False,
        expire_on_commit=False,
    )
    engine_module = import_module("src.infrastructure.database.engine")
    monkeypatch.setattr(engine_module, "SessionFactory", scan_session_factory)
    monkeypatch.setattr(engine_module, "engine", SimpleNamespace(dispose=AsyncMock()))
    monkeypatch.setattr(email_tasks.app, "send_task", capture_send_task)

    assert await asyncio.to_thread(email_tasks.scan_pending_email_outbox.run) == 1
    assert published == [
        (
            "identity.email_outbox.deliver",
            [str(message_id)],
            settings.celery_task_default_queue,
        )
    ]
    await scan_engine.dispose()


@pytest.mark.anyio
async def test_password_reset_token_repository_round_trips_and_consumes_atomically(
    isolated_session_factory: async_sessionmaker[AsyncSession],
) -> None:

    from src.modules.identity.domain import PasswordResetToken
    from src.modules.identity.infrastructure.models import PasswordResetTokenModel
    from src.modules.identity.infrastructure.repositories import (
        SqlAlchemyPasswordResetTokenRepository,
    )
    from src.shared.domain import UserId

    raw_token = "raw-password-reset-token-for-persistence-test"
    token_hash = hashlib.sha256(raw_token.encode("utf-8")).hexdigest()
    user_id = await create_unverified_user(
        isolated_session_factory,
        "password-reset-persistence@example.test",
    )
    created_at = datetime.now(UTC)
    expires_at = created_at + timedelta(minutes=15)
    consumed_at = created_at + timedelta(minutes=1)
    token = PasswordResetToken.create(
        token_hash,
        UserId(user_id),
        expires_at,
        created_at=created_at,
    )

    async with isolated_session_factory() as session:
        async with session.begin():
            await SqlAlchemyPasswordResetTokenRepository(session).add(token)

    async with isolated_session_factory() as session:
        async with session.begin():
            repository = SqlAlchemyPasswordResetTokenRepository(session)
            persisted = await repository.get_by_token_hash(token_hash)

            assert persisted is not None
            assert persisted.user_id == UserId(user_id)
            assert persisted.created_at == created_at
            assert persisted.expires_at == expires_at
            assert persisted.consumed_at is None
            assert raw_token not in persisted.token_hash
            assert await repository.consume(persisted, at=consumed_at)

    async with isolated_session_factory() as session:
        record = await session.get(PasswordResetTokenModel, token_hash)

    assert record is not None
    assert record.created_at == created_at
    assert record.expires_at == expires_at
    assert record.consumed_at == consumed_at
