import re
from datetime import UTC, datetime
from typing import Self

from src.modules.identity.domain.exceptions import InvalidPasswordResetTokenError
from src.modules.identity.domain.value_objects.user_id import UserId

_TOKEN_HASH_PATTERN = re.compile(r"[0-9a-f]{64}\Z")


class PasswordResetToken:
    """Single-use reset token, stored only as the SHA-256 hex of the raw token.

    Usable while unconsumed and ``created_at <= now < expires_at``. The same
    rules are enforced by CHECK constraints on identity_password_reset_tokens.
    """

    __slots__ = (
        "_consumed_at",
        "_created_at",
        "_expires_at",
        "_token_hash",
        "_user_id",
    )

    def __init__(
        self,
        token_hash: str,
        user_id: UserId,
        created_at: datetime,
        expires_at: datetime,
        *,
        consumed_at: datetime | None = None,
    ) -> None:
        if not isinstance(token_hash, str) or not _TOKEN_HASH_PATTERN.fullmatch(
            token_hash
        ):
            raise InvalidPasswordResetTokenError()
        if not isinstance(user_id, UserId):
            raise InvalidPasswordResetTokenError()

        created = _as_utc(created_at)
        expires = _as_utc(expires_at)
        consumed = _as_utc(consumed_at) if consumed_at is not None else None
        if expires <= created or (
            consumed is not None and not created <= consumed < expires
        ):
            raise InvalidPasswordResetTokenError()

        self._token_hash = token_hash
        self._user_id = user_id
        self._created_at = created
        self._expires_at = expires
        self._consumed_at = consumed

    @classmethod
    def create(
        cls,
        token_hash: str,
        user_id: UserId,
        expires_at: datetime,
        *,
        created_at: datetime | None = None,
    ) -> Self:
        return cls(
            token_hash,
            user_id,
            created_at if created_at is not None else datetime.now(UTC),
            expires_at,
        )

    @property
    def token_hash(self) -> str:
        return self._token_hash

    @property
    def user_id(self) -> UserId:
        return self._user_id

    @property
    def created_at(self) -> datetime:
        return self._created_at

    @property
    def expires_at(self) -> datetime:
        return self._expires_at

    @property
    def consumed_at(self) -> datetime | None:
        return self._consumed_at

    @property
    def is_consumed(self) -> bool:
        return self._consumed_at is not None

    def is_expired(self, *, at: datetime | None = None) -> bool:
        timestamp = _as_utc(at) if at is not None else datetime.now(UTC)
        return timestamp >= self._expires_at

    def is_usable(self, *, at: datetime | None = None) -> bool:
        timestamp = _as_utc(at) if at is not None else datetime.now(UTC)
        return (
            self._consumed_at is None
            and self._created_at <= timestamp < self._expires_at
        )

    def validate_consumption(self, *, at: datetime) -> datetime:
        timestamp = _as_utc(at)
        if not self.is_usable(at=timestamp):
            raise InvalidPasswordResetTokenError()
        return timestamp

    def consume(self, *, at: datetime) -> None:
        timestamp = self.validate_consumption(at=at)
        self._consumed_at = timestamp

    def __repr__(self) -> str:
        return "PasswordResetToken(token_hash=<redacted>)"


def _as_utc(value: datetime) -> datetime:
    if not isinstance(value, datetime) or value.utcoffset() is None:
        raise InvalidPasswordResetTokenError()
    return value.astimezone(UTC)
