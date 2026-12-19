from datetime import UTC, datetime, timedelta
from inspect import iscoroutinefunction
from typing import get_type_hints
from uuid import UUID

import pytest

from src.modules.identity.domain import (
    InvalidPasswordResetTokenError,
    PasswordResetToken,
    PasswordResetTokenRepository,
)
from src.shared.domain import UserId

_TOKEN_HASH = "a" * 64
_USER_ID = UserId(UUID("123e4567-e89b-42d3-a456-426614174000"))
_CREATED_AT = datetime(2026, 1, 1, tzinfo=UTC)
_EXPIRES_AT = _CREATED_AT + timedelta(minutes=15)


def test_password_reset_token_creation_normalizes_timestamps_to_utc() -> None:
    local_created = datetime.fromisoformat("2026-01-01T12:00:00+02:00")
    local_expiry = datetime.fromisoformat("2026-01-01T12:15:00+02:00")

    token = PasswordResetToken.create(
        _TOKEN_HASH,
        _USER_ID,
        local_expiry,
        created_at=local_created,
    )

    assert token.token_hash == _TOKEN_HASH
    assert token.user_id == _USER_ID
    assert token.created_at == datetime(2026, 1, 1, 10, tzinfo=UTC)
    assert token.expires_at == datetime(2026, 1, 1, 10, 15, tzinfo=UTC)
    assert token.created_at.utcoffset() == timedelta(0)
    assert token.expires_at.utcoffset() == timedelta(0)
    assert token.consumed_at is None
    assert token.is_consumed is False
    assert token.is_usable(at=datetime(2026, 1, 1, 10, tzinfo=UTC))
    assert _TOKEN_HASH not in repr(token)


@pytest.mark.parametrize(
    ("token_hash", "user_id", "created_at", "expires_at", "consumed_at"),
    [
        ("not-a-digest", _USER_ID, _CREATED_AT, _EXPIRES_AT, None),
        (_TOKEN_HASH.upper(), _USER_ID, _CREATED_AT, _EXPIRES_AT, None),
        (_TOKEN_HASH, "not-a-user-id", _CREATED_AT, _EXPIRES_AT, None),
        (_TOKEN_HASH, _USER_ID, datetime(2026, 1, 1), _EXPIRES_AT, None),
        (_TOKEN_HASH, _USER_ID, _CREATED_AT, _CREATED_AT, None),
        (
            _TOKEN_HASH,
            _USER_ID,
            _CREATED_AT,
            _EXPIRES_AT,
            _CREATED_AT - timedelta(seconds=1),
        ),
        (_TOKEN_HASH, _USER_ID, _CREATED_AT, _EXPIRES_AT, _EXPIRES_AT),
    ],
)
def test_password_reset_token_rejects_invalid_state(
    token_hash: str,
    user_id: UserId,
    created_at: datetime,
    expires_at: datetime,
    consumed_at: datetime | None,
) -> None:
    with pytest.raises(InvalidPasswordResetTokenError):
        PasswordResetToken(
            token_hash,
            user_id,
            created_at,
            expires_at,
            consumed_at=consumed_at,
        )


def test_password_reset_token_expiry_boundary_is_exclusive() -> None:
    token = _new_token()

    assert not token.is_expired(at=_EXPIRES_AT - timedelta(microseconds=1))
    assert token.is_usable(at=_EXPIRES_AT - timedelta(microseconds=1))
    assert token.is_expired(at=_EXPIRES_AT)
    assert not token.is_usable(at=_EXPIRES_AT)


def test_password_reset_token_cannot_be_used_before_creation() -> None:
    token = _new_token()

    assert not token.is_usable(at=_CREATED_AT - timedelta(microseconds=1))
    with pytest.raises(InvalidPasswordResetTokenError):
        token.consume(at=_CREATED_AT - timedelta(microseconds=1))
    assert token.consumed_at is None


def test_password_reset_token_consumption_is_single_use() -> None:
    token = _new_token()
    consumed_at = _CREATED_AT + timedelta(minutes=1)

    token.consume(at=consumed_at)

    assert token.consumed_at == consumed_at
    assert token.is_consumed
    assert not token.is_usable(at=consumed_at)
    with pytest.raises(InvalidPasswordResetTokenError):
        token.consume(at=consumed_at + timedelta(seconds=1))
    assert token.consumed_at == consumed_at


def test_password_reset_token_cannot_be_consumed_after_expiry() -> None:
    token = _new_token()

    with pytest.raises(InvalidPasswordResetTokenError):
        token.consume(at=_EXPIRES_AT)

    assert token.consumed_at is None


def test_password_reset_token_requires_timezone_aware_consumption_time() -> None:
    token = _new_token()

    with pytest.raises(InvalidPasswordResetTokenError):
        token.consume(at=datetime(2026, 1, 1, 0, 1))

    assert token.consumed_at is None


def test_password_reset_token_repository_contract() -> None:
    assert iscoroutinefunction(PasswordResetTokenRepository.get_by_token_hash)
    assert get_type_hints(PasswordResetTokenRepository.get_by_token_hash) == {
        "token_hash": str,
        "return": PasswordResetToken | None,
    }
    assert get_type_hints(PasswordResetTokenRepository.add) == {
        "token": PasswordResetToken,
        "return": type(None),
    }
    assert get_type_hints(PasswordResetTokenRepository.consume) == {
        "token": PasswordResetToken,
        "at": datetime,
        "return": bool,
    }


def _new_token() -> PasswordResetToken:
    return PasswordResetToken.create(
        _TOKEN_HASH,
        _USER_ID,
        _EXPIRES_AT,
        created_at=_CREATED_AT,
    )
