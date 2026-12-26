from datetime import UTC, datetime

from src.modules.identity.domain.exceptions import InvalidEmailChangeError
from src.modules.identity.domain.value_objects.email import Email
from src.shared.domain import UserId


class EmailChange:
    """A new address that its owner still has to confirm by opening a link.

    A user has one at most: asking for another address replaces it. The raw
    token is only in the email; here is its SHA-256 hex digest.
    """

    __slots__ = ("_created_at", "_expires_at", "_new_email", "_token_hash", "_user_id")

    def __init__(
        self,
        user_id: UserId,
        new_email: Email,
        token_hash: str,
        *,
        created_at: datetime,
        expires_at: datetime,
    ) -> None:
        if created_at.utcoffset() is None or expires_at.utcoffset() is None:
            raise InvalidEmailChangeError()
        if len(token_hash) != 64 or expires_at <= created_at:
            raise InvalidEmailChangeError()
        self._user_id = user_id
        self._new_email = new_email
        self._token_hash = token_hash
        self._created_at = created_at.astimezone(UTC)
        self._expires_at = expires_at.astimezone(UTC)

    @property
    def user_id(self) -> UserId:
        return self._user_id

    @property
    def new_email(self) -> Email:
        return self._new_email

    @property
    def token_hash(self) -> str:
        return self._token_hash

    @property
    def created_at(self) -> datetime:
        return self._created_at

    @property
    def expires_at(self) -> datetime:
        return self._expires_at

    def is_open(self, *, at: datetime) -> bool:
        return at < self._expires_at

    def __repr__(self) -> str:
        return "EmailChange(token_hash=<redacted>)"
