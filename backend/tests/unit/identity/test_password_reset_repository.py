from datetime import UTC, datetime, timedelta
from types import SimpleNamespace
from unittest.mock import AsyncMock
from uuid import UUID

import pytest
from sqlalchemy.ext.asyncio import AsyncSession

from src.modules.identity.domain import (
    InvalidPasswordResetTokenError,
    PasswordResetToken,
)
from src.modules.identity.infrastructure.repositories import (
    SqlAlchemyPasswordResetTokenRepository,
)
from src.shared.domain import UserId

_USER_ID = UserId(UUID("123e4567-e89b-42d3-a456-426614174000"))
_CREATED_AT = datetime(2026, 1, 1, tzinfo=UTC)
_CONSUMED_AT = _CREATED_AT + timedelta(minutes=1)


@pytest.mark.anyio
async def test_failed_consume_leaves_domain_token_unchanged() -> None:
    session = AsyncMock(spec=AsyncSession)
    session.execute.return_value = SimpleNamespace(rowcount=0)
    repository = SqlAlchemyPasswordResetTokenRepository(session)
    token = PasswordResetToken.create(
        "a" * 64,
        _USER_ID,
        _CREATED_AT + timedelta(minutes=15),
        created_at=_CREATED_AT,
    )

    consumed = await repository.consume(token, at=_CONSUMED_AT)

    assert consumed is False
    assert token.consumed_at is None
    session.execute.assert_awaited_once()


@pytest.mark.anyio
async def test_password_reset_token_is_validated_before_persistence() -> None:
    session = AsyncMock(spec=AsyncSession)
    repository = SqlAlchemyPasswordResetTokenRepository(session)
    token = PasswordResetToken.create(
        "a" * 64,
        _USER_ID,
        _CREATED_AT + timedelta(minutes=15),
        created_at=_CREATED_AT,
    )

    with pytest.raises(InvalidPasswordResetTokenError):
        await repository.consume(token, at=_CREATED_AT + timedelta(minutes=15))

    assert token.consumed_at is None
    session.execute.assert_not_awaited()


@pytest.mark.anyio
async def test_successful_consume_updates_domain_token() -> None:
    session = AsyncMock(spec=AsyncSession)
    session.execute.return_value = SimpleNamespace(rowcount=1)
    repository = SqlAlchemyPasswordResetTokenRepository(session)
    token = PasswordResetToken.create(
        "a" * 64,
        _USER_ID,
        _CREATED_AT + timedelta(minutes=15),
        created_at=_CREATED_AT,
    )

    consumed = await repository.consume(token, at=_CONSUMED_AT)

    assert consumed is True
    assert token.consumed_at == _CONSUMED_AT


@pytest.mark.anyio
async def test_invalidate_active_tokens_filters_out_expired_records() -> None:
    from sqlalchemy.dialects import postgresql

    session = AsyncMock(spec=AsyncSession)
    repository = SqlAlchemyPasswordResetTokenRepository(session)

    await repository.invalidate_active_for_user(_USER_ID, at=_CONSUMED_AT)

    statement = session.execute.await_args.args[0]
    sql = str(statement.compile(dialect=postgresql.dialect()))
    assert "consumed_at IS NULL" in sql
    assert "created_at <=" in sql
    assert "expires_at >" in sql
    assert "UPDATE identity_password_reset_tokens" in sql
