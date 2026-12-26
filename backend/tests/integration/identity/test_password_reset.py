import asyncio
import hashlib
from contextlib import asynccontextmanager
from datetime import UTC, datetime, timedelta
from types import SimpleNamespace
from unittest.mock import AsyncMock
from uuid import uuid4

import pytest
from sqlalchemy import select
from sqlalchemy.ext.asyncio import (
    AsyncEngine,
    AsyncSession,
    async_sessionmaker,
    create_async_engine,
)

from src.composition.identity import build_identity_unit_of_work
from src.core.config import settings
from src.modules.identity.application.email_delivery import EmailOutboxDispatcher
from src.modules.identity.application.password_reset_service import PasswordResetService
from src.modules.identity.domain.value_objects.password_hash import PasswordHash
from src.modules.identity.infrastructure.models import UserModel
from src.modules.identity.infrastructure.unit_of_work import (
    SqlAlchemyIdentityUnitOfWork,
)
from tests.integration.identity.support import (
    CapturingEmailProvider,
    account_profiles,
    create_unverified_user,
)


@pytest.mark.anyio
async def test_password_reset_token_consumption_allows_only_one_concurrent_winner(
    isolated_session_factory: async_sessionmaker[AsyncSession],
) -> None:
    import hashlib

    from src.modules.identity.domain import PasswordResetToken
    from src.modules.identity.infrastructure.repositories import (
        SqlAlchemyPasswordResetTokenRepository,
    )
    from src.shared.domain import UserId

    token_hash = hashlib.sha256(b"concurrent-password-reset").hexdigest()
    user_id = await create_unverified_user(
        isolated_session_factory,
        "password-reset-concurrency@example.test",
    )
    created_at = datetime.now(UTC)
    expires_at = created_at + timedelta(minutes=15)
    at = created_at + timedelta(minutes=1)
    token = PasswordResetToken.create(
        token_hash,
        UserId(user_id),
        expires_at,
        created_at=created_at,
    )
    async with isolated_session_factory() as session:
        async with session.begin():
            await SqlAlchemyPasswordResetTokenRepository(session).add(token)

    ready = asyncio.Event()
    loaded_count = 0

    async def consume_once() -> tuple[bool, datetime | None]:
        nonlocal loaded_count
        async with isolated_session_factory() as session:
            async with session.begin():
                repository = SqlAlchemyPasswordResetTokenRepository(session)
                persisted = await repository.get_by_token_hash(token_hash)
                assert persisted is not None
                loaded_count += 1
                if loaded_count == 2:
                    ready.set()
                await asyncio.wait_for(ready.wait(), timeout=5)
                consumed = await repository.consume(persisted, at=at)
                return consumed, persisted.consumed_at

    results = await asyncio.gather(consume_once(), consume_once())

    assert sorted(consumed for consumed, _ in results) == [False, True]
    assert all(consumed_at is None for consumed, consumed_at in results if not consumed)
    assert all(consumed_at == at for consumed, consumed_at in results if consumed)


@pytest.mark.anyio
async def test_password_reset_token_database_constraints_and_account_cascade(
    isolated_session_factory: async_sessionmaker[AsyncSession],
) -> None:
    import hashlib

    from sqlalchemy import delete
    from sqlalchemy.exc import IntegrityError

    from src.modules.identity.domain import PasswordResetToken
    from src.modules.identity.infrastructure.models import PasswordResetTokenModel
    from src.modules.identity.infrastructure.repositories import (
        SqlAlchemyPasswordResetTokenRepository,
    )
    from src.shared.domain import UserId

    now = datetime.now(UTC)
    orphan = PasswordResetToken.create(
        hashlib.sha256(b"orphan-password-reset").hexdigest(),
        UserId(uuid4()),
        now + timedelta(minutes=15),
        created_at=now,
    )
    async with isolated_session_factory() as session:
        with pytest.raises(IntegrityError):
            async with session.begin():
                await SqlAlchemyPasswordResetTokenRepository(session).add(orphan)
                await session.flush()

    user_id = await create_unverified_user(
        isolated_session_factory,
        "password-reset-constraint@example.test",
    )
    async with isolated_session_factory() as session:
        with pytest.raises(IntegrityError):
            async with session.begin():
                session.add(
                    PasswordResetTokenModel(
                        token_hash="g" * 64,
                        user_id=user_id,
                        created_at=now,
                        expires_at=now + timedelta(minutes=15),
                    )
                )
                await session.flush()

    invalid_timestamps = (
        (now, now),
        (now, now + timedelta(minutes=15), now + timedelta(minutes=15)),
    )
    for index, timestamps in enumerate(invalid_timestamps):
        created_at, expires_at, *consumed_at = timestamps
        async with isolated_session_factory() as session:
            with pytest.raises(IntegrityError):
                async with session.begin():
                    session.add(
                        PasswordResetTokenModel(
                            token_hash=hashlib.sha256(
                                f"invalid-timestamp-{index}".encode("utf-8")
                            ).hexdigest(),
                            user_id=user_id,
                            created_at=created_at,
                            expires_at=expires_at,
                            consumed_at=consumed_at[0] if consumed_at else None,
                        )
                    )
                    await session.flush()

    token_hash = hashlib.sha256(b"cascade-password-reset").hexdigest()
    token = PasswordResetToken.create(
        token_hash,
        UserId(user_id),
        now + timedelta(minutes=15),
        created_at=now,
    )
    async with isolated_session_factory() as session:
        async with session.begin():
            await SqlAlchemyPasswordResetTokenRepository(session).add(token)
    async with isolated_session_factory() as session:
        async with session.begin():
            await session.execute(delete(UserModel).where(UserModel.id == user_id))
    async with isolated_session_factory() as session:
        assert await session.get(PasswordResetTokenModel, token_hash) is None


@pytest.mark.anyio
async def test_concurrent_password_reset_requests_leave_one_active_token(
    isolated_session_factory: async_sessionmaker[AsyncSession],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    import asyncio

    from cryptography.fernet import Fernet
    from pydantic import SecretStr
    from sqlalchemy import select

    from src.modules.identity.domain.value_objects.password_hash import PasswordHash
    from src.modules.identity.infrastructure.email_outbox_repository import (
        SqlAlchemyEmailOutboxRepository,
    )
    from src.modules.identity.infrastructure.models import (
        EmailOutboxModel,
        PasswordResetTokenModel,
    )

    class TestPasswordHasher:
        def hash(self, password: str) -> PasswordHash:
            return PasswordHash(f"hashed:{password}")

        def verify(self, _password: str, _password_hash: PasswordHash) -> bool:
            return False

        def needs_rehash(self, _password_hash: PasswordHash) -> bool:
            return False

    user_id = await create_unverified_user(
        isolated_session_factory,
        "concurrent-reset-request@example.test",
    )
    encryption_key = Fernet.generate_key()
    monkeypatch.setattr(
        settings,
        "email_outbox_encryption_key",
        SecretStr(encryption_key.decode("ascii")),
    )

    async def request_reset() -> None:
        async with isolated_session_factory() as session:
            service = PasswordResetService(
                unit_of_work=build_identity_unit_of_work(session),
                password_hasher=TestPasswordHasher(),
                config=SimpleNamespace(
                    password_reset_token_lifetime=timedelta(minutes=15)
                ),
                clock=SimpleNamespace(now=lambda: datetime.now(UTC)),
            )
            await service.request("concurrent-reset-request@example.test")

    await asyncio.gather(request_reset(), request_reset())

    async with isolated_session_factory() as session:
        tokens = (
            await session.scalars(
                select(PasswordResetTokenModel).where(
                    PasswordResetTokenModel.user_id == user_id
                )
            )
        ).all()
        messages = (
            await session.scalars(
                select(EmailOutboxModel).where(EmailOutboxModel.user_id == user_id)
            )
        ).all()

    now = datetime.now(UTC)
    active = [
        token
        for token in tokens
        if token.consumed_at is None and token.expires_at > now
    ]
    assert len(tokens) == 2
    assert len(active) == 1
    assert len(messages) == 2
    cipher = SqlAlchemyEmailOutboxRepository(session)._cipher()
    for message in messages:
        plaintext = cipher.decrypt(message.encrypted_payload.encode("ascii")).decode(
            "utf-8"
        )
        assert "concurrent-reset-request@example.test" in plaintext
        assert plaintext not in message.encrypted_payload


@pytest.mark.anyio
async def test_password_reset_outbox_persistence_failure_rolls_back_token(
    isolated_session_factory: async_sessionmaker[AsyncSession],
) -> None:
    from src.modules.identity.application.exceptions import (
        PasswordResetOutboxPersistenceError,
    )
    from src.modules.identity.infrastructure.models import PasswordResetTokenModel

    email = "password-reset-outbox-failure@example.test"
    user_id = await create_unverified_user(isolated_session_factory, email)

    class FailingOutbox:
        async def add(self, _message) -> None:
            return None

    class FailingOutboxUnitOfWork(SqlAlchemyIdentityUnitOfWork):
        def __init__(self, session: AsyncSession) -> None:
            super().__init__(session, account_profiles(session))
            self.email_outbox = FailingOutbox()

        async def flush(self) -> None:
            raise RuntimeError("sensitive database failure detail")

    class TestPasswordHasher:
        def hash(self, password: str) -> PasswordHash:
            return PasswordHash(f"hashed:{password}")

        def verify(self, _password: str, _password_hash: PasswordHash) -> bool:
            return False

        def needs_rehash(self, _password_hash: PasswordHash) -> bool:
            return False

    async with isolated_session_factory() as session:
        service = PasswordResetService(
            unit_of_work=FailingOutboxUnitOfWork(session),
            password_hasher=TestPasswordHasher(),
            config=SimpleNamespace(password_reset_token_lifetime=timedelta(minutes=15)),
            clock=SimpleNamespace(now=lambda: datetime.now(UTC)),
        )
        with pytest.raises(PasswordResetOutboxPersistenceError) as error:
            await service.request(email)
        assert str(error.value) == ""

    async with isolated_session_factory() as session:
        tokens = (
            await session.scalars(
                select(PasswordResetTokenModel).where(
                    PasswordResetTokenModel.user_id == user_id
                )
            )
        ).all()
    assert tokens == []


@pytest.mark.anyio
async def test_password_reset_email_uses_shared_outbox_scan_and_dispatch(
    isolated_engine: AsyncEngine,
    isolated_session_factory: async_sessionmaker[AsyncSession],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    from importlib import import_module

    from cryptography.fernet import Fernet
    from pydantic import SecretStr
    from sqlalchemy.pool import NullPool

    from src.infrastructure.celery_app import email_tasks
    from src.modules.identity.infrastructure.models import EmailOutboxModel

    email = "password-reset-outbox@example.test"
    user_id = await create_unverified_user(isolated_session_factory, email)
    monkeypatch.setattr(
        settings,
        "email_outbox_encryption_key",
        SecretStr(Fernet.generate_key().decode("ascii")),
    )
    frontend_url = "https://frontend.cubiland.example"

    class TestPasswordHasher:
        def hash(self, password: str) -> PasswordHash:
            return PasswordHash(f"hashed:{password}")

        def verify(self, _password: str, _password_hash: PasswordHash) -> bool:
            return False

        def needs_rehash(self, _password_hash: PasswordHash) -> bool:
            return False

    async with isolated_session_factory() as session:
        service = PasswordResetService(
            unit_of_work=build_identity_unit_of_work(session),
            password_hasher=TestPasswordHasher(),
            config=SimpleNamespace(password_reset_token_lifetime=timedelta(minutes=37)),
            clock=SimpleNamespace(now=lambda: datetime.now(UTC)),
            frontend_url=frontend_url,
        )
        await service.request(email)

    async with isolated_session_factory() as session:
        message = await session.scalar(
            select(EmailOutboxModel).where(EmailOutboxModel.user_id == user_id)
        )
    assert message is not None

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
            [str(message.id)],
            settings.celery_task_default_queue,
        )
    ]

    provider = CapturingEmailProvider()
    async with isolated_session_factory() as session:
        dispatcher = EmailOutboxDispatcher(
            build_identity_unit_of_work(session),
            provider,
            SimpleNamespace(now=lambda: datetime.now(UTC)),
        )
        assert await dispatcher.deliver(message.id)

    assert len(provider.emails) == 1
    delivered_body = provider.emails[0][2]
    assert f"{frontend_url}/reset-password?token=" in delivered_body
    assert "expires in 37 minutes" in delivered_body
    await scan_engine.dispose()


@pytest.mark.anyio
async def test_concurrent_password_reset_requests_maintain_one_active_token(
    isolated_session_factory: async_sessionmaker[AsyncSession],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    import asyncio
    import json
    from types import SimpleNamespace
    from urllib.parse import parse_qs, urlparse

    from cryptography.fernet import Fernet
    from pydantic import SecretStr
    from sqlalchemy import select

    from src.modules.identity.domain.value_objects.password_hash import PasswordHash
    from src.modules.identity.infrastructure.email_outbox_repository import (
        SqlAlchemyEmailOutboxRepository,
    )
    from src.modules.identity.infrastructure.models import (
        EmailOutboxModel,
        PasswordResetTokenModel,
    )
    from src.modules.identity.infrastructure.repositories import (
        SqlAlchemyUserRepository,
    )

    email = "concurrent-reset@example.test"
    user_id = await create_unverified_user(isolated_session_factory, email)
    monkeypatch.setattr(
        settings,
        "email_outbox_encryption_key",
        SecretStr(Fernet.generate_key().decode("ascii")),
    )

    class TestPasswordHasher:
        def hash(self, password: str) -> PasswordHash:
            return PasswordHash(f"hashed:{password}")

        def verify(self, _password: str, _password_hash: PasswordHash) -> bool:
            return False

        def needs_rehash(self, _password_hash: PasswordHash) -> bool:
            return False

    first_time = datetime.now(UTC)
    clock_calls: list[tuple[str, datetime]] = []
    lock_acquisitions: list[str] = []
    execution_events: list[tuple[str, str]] = []
    second_before_lock = asyncio.Event()
    release_second_lock = asyncio.Event()
    first_account_lock_acquired = asyncio.Event()
    session_ids: set[int] = set()
    production_calls: list[str] = []
    tasks: list[asyncio.Task[None]] = []

    async def wait_for_event_or_task(
        event: asyncio.Event,
        task: asyncio.Task[None],
        event_name: str,
    ) -> None:
        event_task = asyncio.create_task(event.wait())
        try:
            done, _ = await asyncio.wait(
                (event_task, task),
                timeout=10,
                return_when=asyncio.FIRST_COMPLETED,
            )
            if task in done:
                result = task.result()
                if isinstance(result, BaseException):
                    raise result
                if not event.is_set():
                    raise AssertionError(
                        f"Password-reset request completed before signaling {event_name}."
                    )
            if not done:
                raise AssertionError(
                    f"Timed out waiting for {event_name}; request task is still running."
                )
        finally:
            if not event_task.done():
                event_task.cancel()
            await asyncio.gather(event_task, return_exceptions=True)

    class ControlledClock:
        def now(self, request_name: str) -> datetime:
            timestamp = first_time + timedelta(seconds=len(clock_calls))
            clock_calls.append((request_name, timestamp))
            execution_events.append(("clock_sampled", request_name))
            return timestamp

    clock = ControlledClock()

    class SynchronizedUserRepository(SqlAlchemyUserRepository):
        def __init__(
            self,
            session: AsyncSession,
            request_name: str,
        ) -> None:
            super().__init__(session)
            self._request_name = request_name

        async def get_by_email_for_update(self, account_email):
            if self._request_name == "second":
                execution_events.append(("before_lock_query", "second"))
                second_before_lock.set()
                await release_second_lock.wait()
            user = await super().get_by_email_for_update(account_email)
            lock_acquisitions.append(self._request_name)
            execution_events.append(("lock_acquired", self._request_name))
            if self._request_name == "first":
                first_account_lock_acquired.set()
            return user

    class SynchronizedUnitOfWork(SqlAlchemyIdentityUnitOfWork):
        def __init__(
            self,
            session: AsyncSession,
            request_name: str,
        ) -> None:
            super().__init__(session, account_profiles(session))
            # SqlAlchemyIdentityUnitOfWork.users is a writable attribute, not a
            # read-only property; replace it with a repository that observes locks.
            self.users = SynchronizedUserRepository(session, request_name)
            self._request_name = request_name

        @asynccontextmanager
        async def transaction(self):
            async with super().transaction() as work:
                yield work
            if self._request_name == "first":
                execution_events.append(("transaction_committed", "first"))

    async def request_reset(request_name: str) -> None:
        async with isolated_session_factory() as session:
            session_ids.add(id(session))
            service = PasswordResetService(
                unit_of_work=SynchronizedUnitOfWork(session, request_name),
                password_hasher=TestPasswordHasher(),
                config=SimpleNamespace(
                    password_reset_token_lifetime=timedelta(minutes=15)
                ),
                clock=SimpleNamespace(now=lambda: clock.now(request_name)),
            )
            assert service.request.__func__ is PasswordResetService.request
            production_calls.append(request_name)
            await service.request(email)

    task_second = asyncio.create_task(request_reset("second"))
    tasks.append(task_second)
    try:
        await wait_for_event_or_task(
            second_before_lock,
            task_second,
            "Request B's pre-lock synchronization event",
        )
        task_first = asyncio.create_task(request_reset("first"))
        tasks.append(task_first)
        await wait_for_event_or_task(
            first_account_lock_acquired,
            task_first,
            "Request A's account-lock acquisition",
        )
        await asyncio.wait_for(task_first, timeout=10)
        release_second_lock.set()
        await asyncio.wait_for(task_second, timeout=10)
    finally:
        release_second_lock.set()
        for task in tasks:
            if not task.done():
                task.cancel()
        await asyncio.gather(*tasks, return_exceptions=True)

    async with isolated_session_factory() as session:
        tokens = (
            await session.scalars(
                select(PasswordResetTokenModel).where(
                    PasswordResetTokenModel.user_id == user_id
                )
            )
        ).all()
        current_time = datetime.now(UTC)
        active_tokens = [
            token
            for token in tokens
            if token.consumed_at is None and token.expires_at > current_time
        ]
        outbox_messages = (
            await session.scalars(
                select(EmailOutboxModel).where(EmailOutboxModel.user_id == user_id)
            )
        ).all()
        cipher = SqlAlchemyEmailOutboxRepository(session)._cipher()

    assert len(tokens) == 2
    assert len(active_tokens) == 1
    tokens_by_created_at = sorted(tokens, key=lambda token: token.created_at)
    assert tokens_by_created_at[0].consumed_at is not None
    assert tokens_by_created_at[1].consumed_at is None
    assert len(session_ids) == 2
    assert production_calls == ["second", "first"]
    assert lock_acquisitions == ["first", "second"]
    assert [name for name, _ in clock_calls] == ["first", "second"]
    assert clock_calls[0][1] < clock_calls[1][1]
    assert execution_events == [
        ("before_lock_query", "second"),
        ("lock_acquired", "first"),
        ("clock_sampled", "first"),
        ("transaction_committed", "first"),
        ("lock_acquired", "second"),
        ("clock_sampled", "second"),
    ]
    assert sum(token.consumed_at is not None for token in tokens) == 1
    assert len(outbox_messages) == 2
    plaintext_messages = [
        cipher.decrypt(message.encrypted_payload.encode("ascii")).decode("utf-8")
        for message in outbox_messages
    ]
    raw_tokens: set[str] = set()
    for plaintext in plaintext_messages:
        body = json.loads(plaintext)["body"]
        reset_url = next(
            line.strip()
            for line in body.splitlines()
            if "/reset-password?token=" in line
        )
        raw_token = parse_qs(urlparse(reset_url).query)["token"][0]
        raw_tokens.add(raw_token)
    assert len(raw_tokens) == 2
    assert {token.token_hash for token in tokens} == {
        hashlib.sha256(raw_token.encode("utf-8")).hexdigest()
        for raw_token in raw_tokens
    }
    for message in outbox_messages:
        plaintext = cipher.decrypt(message.encrypted_payload.encode("ascii")).decode(
            "utf-8"
        )
        assert email in plaintext
        assert plaintext not in message.encrypted_payload
        assert all(
            raw_token not in message.encrypted_payload for raw_token in raw_tokens
        )
