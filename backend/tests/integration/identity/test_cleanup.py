"""What the nightly cleanup deletes, and what it has to leave."""

import asyncio
from datetime import UTC, datetime, timedelta
from importlib import import_module
from uuid import UUID, uuid4

import pytest
from sqlalchemy import select
from sqlalchemy.ext.asyncio import (
    AsyncEngine,
    AsyncSession,
    async_sessionmaker,
    create_async_engine,
)
from sqlalchemy.pool import NullPool

from src.composition.identity import build_identity_unit_of_work
from src.infrastructure.celery_app import cleanup_tasks
from src.modules.identity.application.cleanup_service import CleanupService
from src.modules.identity.infrastructure.models import (
    EmailChangeModel,
    EmailOutboxModel,
    EmailVerificationTokenModel,
    PasswordResetTokenModel,
    RefreshSessionModel,
    UserModel,
)

pytestmark = pytest.mark.anyio

NOW = datetime(2026, 12, 26, 2, 30, tzinfo=UTC)
CREATED = NOW - timedelta(days=60)
EXPIRED, OPEN = NOW - timedelta(seconds=1), NOW + timedelta(seconds=1)


class Clock:
    def now(self) -> datetime:
        return NOW


def _user() -> UserModel:
    user_id = uuid4()
    return UserModel(
        id=user_id,
        email=f"{user_id}@example.test",
        password_hash="hash",
        is_active=True,
        is_verified=True,
        created_at=CREATED,
        updated_at=CREATED,
    )


def _hash() -> str:
    return uuid4().hex * 2


def _session(user_id: UUID, expires_at: datetime, **values) -> RefreshSessionModel:
    return RefreshSessionModel(
        id=uuid4(),
        user_id=user_id,
        token_hash=_hash(),
        token_family_id=uuid4(),
        created_at=CREATED,
        expires_at=expires_at,
        **values,
    )


def _email(user_id: UUID, status: str, **values) -> EmailOutboxModel:
    return EmailOutboxModel(
        id=uuid4(),
        user_id=user_id,
        encrypted_payload="payload",
        created_at=CREATED,
        attempt_count=1,
        status=status,
        available_at=CREATED,
        **values,
    )


async def test_cleanup_deletes_only_what_has_expired(
    isolated_engine: AsyncEngine,
) -> None:
    sessions = async_sessionmaker(isolated_engine, expire_on_commit=False)
    user, other = _user(), _user()
    live = _session(user.id, OPEN)
    # Replaced, but its token still has to be recognized as stolen.
    replaced = _session(
        user.id, OPEN, revoked_at=CREATED, replaced_by_session_id=live.id
    )
    old = _session(
        user.id, EXPIRED, revoked_at=CREATED, replaced_by_session_id=replaced.id
    )
    kept_emails = [
        _email(user.id, "pending"),
        _email(user.id, "sent", sent_at=NOW - timedelta(days=6)),
        _email(user.id, "failed", failed_at=NOW - timedelta(days=29)),
    ]
    async with sessions.begin() as session:
        session.add_all([user, other])
        await session.flush()
        # Each one references the session that replaced it.
        for record in (live, replaced, old):
            session.add(record)
            await session.flush()
        for owner, expires_at in ((user, EXPIRED), (other, OPEN)):
            session.add_all(
                [
                    EmailVerificationTokenModel(
                        token_hash=_hash(), user_id=owner.id, expires_at=expires_at
                    ),
                    PasswordResetTokenModel(
                        token_hash=_hash(),
                        user_id=owner.id,
                        created_at=CREATED,
                        expires_at=expires_at,
                    ),
                    EmailChangeModel(
                        user_id=owner.id,
                        new_email=f"new-{owner.email}",
                        token_hash=_hash(),
                        created_at=CREATED,
                        expires_at=expires_at,
                    ),
                ]
            )
        session.add_all(
            [
                *kept_emails,
                _email(user.id, "sent", sent_at=NOW - timedelta(days=7)),
                _email(user.id, "failed", failed_at=NOW - timedelta(days=30)),
            ]
        )

    async def clean_up() -> dict[str, int]:
        async with AsyncSession(isolated_engine) as session:
            service = CleanupService(build_identity_unit_of_work(session), Clock())
            return await service.delete_expired()

    assert await clean_up() == {
        "sessions": 1,
        "verification_links": 1,
        "password_reset_links": 1,
        "email_changes": 1,
        "emails": 2,
    }
    # Nothing is left to do for a second run.
    assert set((await clean_up()).values()) == {0}

    async with sessions() as session:
        assert set(await session.scalars(select(RefreshSessionModel.id))) == {
            live.id,
            replaced.id,
        }
        assert set(await session.scalars(select(EmailOutboxModel.id))) == {
            email.id for email in kept_emails
        }
        for model in (
            EmailVerificationTokenModel,
            PasswordResetTokenModel,
            EmailChangeModel,
        ):
            assert (await session.scalars(select(model.user_id))).all() == [other.id]


async def test_task_deletes_by_the_time_of_its_run(
    isolated_engine: AsyncEngine, monkeypatch: pytest.MonkeyPatch
) -> None:
    now = datetime.now(UTC)
    user = _user()
    # The task runs in an event loop of its own and needs its own connections.
    task_engine = create_async_engine(isolated_engine.url, poolclass=NullPool)
    sessions = async_sessionmaker(task_engine, expire_on_commit=False)
    open_session = _session(user.id, now + timedelta(days=1))
    async with sessions.begin() as session:
        session.add(user)
        await session.flush()
        session.add_all([open_session, _session(user.id, now)])
    engine_module = import_module("src.infrastructure.database.engine")
    monkeypatch.setattr(engine_module, "SessionFactory", sessions)
    monkeypatch.setattr(engine_module, "engine", task_engine)

    deleted = await asyncio.to_thread(cleanup_tasks.delete_expired_identity_data.run)

    assert deleted["sessions"] == 1
    async with sessions() as session:
        kept = await session.scalars(select(RefreshSessionModel.id))
        assert kept.all() == [open_session.id]
    await task_engine.dispose()
