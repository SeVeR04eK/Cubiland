from datetime import UTC, datetime

from src.modules.identity.domain.exceptions import InvalidEmailVerificationTokenError
from src.modules.identity.domain.value_objects.user_id import UserId


class EmailVerificationToken:
    __slots__ = ("_consumed_at", "_expires_at", "_token_hash", "_user_id")

    def __init__(
        self,
        token_hash: str,
        user_id: UserId,
        expires_at: datetime,
        *,
        consumed_at: datetime | None = None,
    ) -> None:
        if len(token_hash) != 64:
            raise InvalidEmailVerificationTokenError()
        if expires_at.utcoffset() is None:
            raise InvalidEmailVerificationTokenError()
        if consumed_at is not None and consumed_at.utcoffset() is None:
            raise InvalidEmailVerificationTokenError()
        self._token_hash = token_hash
        self._user_id = user_id
        self._expires_at = expires_at.astimezone(UTC)
        self._consumed_at = (
            consumed_at.astimezone(UTC) if consumed_at is not None else None
        )

    @property
    def token_hash(self) -> str:
        return self._token_hash

    @property
    def user_id(self) -> UserId:
        return self._user_id

    @property
    def expires_at(self) -> datetime:
        return self._expires_at

    @property
    def consumed_at(self) -> datetime | None:
        return self._consumed_at

    def consume(self, *, at: datetime) -> None:
        if at.utcoffset() is None:
            raise InvalidEmailVerificationTokenError()
        timestamp = at.astimezone(UTC)
        if self._consumed_at is not None or self._expires_at <= timestamp:
            raise InvalidEmailVerificationTokenError()
        self._consumed_at = timestamp

    def invalidate(self, *, at: datetime) -> None:
        """Retire a superseded token.

        Unlike consume(), this does not fail if the token expired or was used.
        """
        if at.utcoffset() is None:
            raise InvalidEmailVerificationTokenError()
        if self._consumed_at is None:
            self._consumed_at = at.astimezone(UTC)
