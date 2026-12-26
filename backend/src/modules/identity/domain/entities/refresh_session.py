from datetime import UTC, datetime
from typing import Self
from uuid import UUID, uuid4

from src.modules.identity.domain.exceptions import InvalidUserStateError
from src.modules.identity.domain.value_objects.device import Device
from src.shared.domain import UserId


class RefreshSession:
    _id: UUID
    _user_id: UserId
    _token_hash: str
    _token_family_id: UUID
    _created_at: datetime
    _expires_at: datetime
    _last_used_at: datetime | None
    _revoked_at: datetime | None
    _replaced_by_session_id: UUID | None
    _device: Device

    __slots__ = (
        "_created_at",
        "_device",
        "_expires_at",
        "_id",
        "_last_used_at",
        "_replaced_by_session_id",
        "_revoked_at",
        "_token_family_id",
        "_token_hash",
        "_user_id",
    )

    def __init__(
        self,
        session_id: UUID,
        user_id: UserId,
        token_hash: str,
        token_family_id: UUID,
        expires_at: datetime,
        *,
        created_at: datetime | None = None,
        last_used_at: datetime | None = None,
        revoked_at: datetime | None = None,
        replaced_by_session_id: UUID | None = None,
        device: Device | None = None,
    ) -> None:
        if session_id.version != 4:
            raise InvalidUserStateError("Refresh session id must be a UUID v4.")
        if not isinstance(user_id, UserId):
            raise InvalidUserStateError("Refresh session user must be a UserId.")
        if not isinstance(token_hash, str) or not token_hash:
            raise InvalidUserStateError("Refresh session token hash is invalid.")
        if token_family_id.version != 4:
            raise InvalidUserStateError(
                "Refresh session token family id must be a UUID v4."
            )

        now = datetime.now(UTC)
        created = _as_utc(created_at, "created_at", now)
        expires = _as_utc(expires_at, "expires_at", now)
        last_used = (
            _as_utc(last_used_at, "last_used_at", now)
            if last_used_at is not None
            else None
        )
        revoked = (
            _as_utc(revoked_at, "revoked_at", now) if revoked_at is not None else None
        )
        if expires < created:
            raise InvalidUserStateError(
                "Refresh session expires_at cannot be earlier than created_at."
            )

        object.__setattr__(self, "_id", session_id)
        object.__setattr__(self, "_user_id", user_id)
        object.__setattr__(self, "_token_hash", token_hash)
        object.__setattr__(self, "_token_family_id", token_family_id)
        object.__setattr__(self, "_created_at", created)
        object.__setattr__(self, "_expires_at", expires)
        object.__setattr__(self, "_last_used_at", last_used)
        object.__setattr__(self, "_revoked_at", revoked)
        object.__setattr__(
            self,
            "_replaced_by_session_id",
            replaced_by_session_id,
        )
        object.__setattr__(self, "_device", device or Device())

    @classmethod
    def create(
        cls,
        user_id: UserId,
        token_hash: str,
        token_family_id: UUID,
        expires_at: datetime,
        *,
        session_id: UUID | None = None,
        device: Device | None = None,
    ) -> Self:
        return cls(
            session_id or uuid4(),
            user_id,
            token_hash,
            token_family_id,
            expires_at,
            device=device,
        )

    @property
    def id(self) -> UUID:
        return self._id

    @property
    def user_id(self) -> UserId:
        return self._user_id

    @property
    def token_hash(self) -> str:
        return self._token_hash

    @property
    def token_family_id(self) -> UUID:
        return self._token_family_id

    @property
    def created_at(self) -> datetime:
        return self._created_at

    @property
    def expires_at(self) -> datetime:
        return self._expires_at

    @property
    def last_used_at(self) -> datetime | None:
        return self._last_used_at

    @property
    def revoked_at(self) -> datetime | None:
        return self._revoked_at

    @property
    def replaced_by_session_id(self) -> UUID | None:
        return self._replaced_by_session_id

    @property
    def device(self) -> Device:
        return self._device

    def is_valid_for(self, user_id: UserId, *, at: datetime) -> bool:
        return (
            self._user_id == user_id
            and self._revoked_at is None
            and self._expires_at > at
        )


def _as_utc(value: datetime | None, field_name: str, fallback: datetime) -> datetime:
    if value is None:
        return fallback
    if not isinstance(value, datetime) or value.utcoffset() is None:
        raise InvalidUserStateError(
            f"Refresh session {field_name} must be timezone-aware."
        )
    return value.astimezone(UTC)
