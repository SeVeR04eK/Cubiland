from datetime import UTC, datetime
from typing import Self

from src.modules.identity.domain.exceptions import InvalidUserStateError
from src.modules.identity.domain.value_objects.email import Email
from src.modules.identity.domain.value_objects.password_hash import PasswordHash
from src.shared.domain import UserId


class User:
    _id: UserId
    _email: Email
    _password_hash: PasswordHash | None
    _password_changed_at: datetime | None
    _is_active: bool
    _is_verified: bool
    _created_at: datetime
    _updated_at: datetime

    __slots__ = (
        "_created_at",
        "_email",
        "_id",
        "_is_active",
        "_is_verified",
        "_password_changed_at",
        "_password_hash",
        "_updated_at",
    )

    def __init__(
        self,
        user_id: UserId,
        email: Email,
        password_hash: PasswordHash | None,
        *,
        is_active: bool = True,
        is_verified: bool = False,
        created_at: datetime | None = None,
        updated_at: datetime | None = None,
        password_changed_at: datetime | None = None,
    ) -> None:
        if not isinstance(user_id, UserId):
            raise InvalidUserStateError("User id must be a UserId.")
        if not isinstance(email, Email):
            raise InvalidUserStateError("User email must be an Email.")
        if password_hash is not None and not isinstance(password_hash, PasswordHash):
            raise InvalidUserStateError("User password must be a PasswordHash.")
        if type(is_active) is not bool or type(is_verified) is not bool:
            raise InvalidUserStateError("User account state must use boolean values.")

        timestamp = _utc_now()
        created = (
            _as_utc(created_at, "created_at") if created_at is not None else timestamp
        )
        updated = (
            _as_utc(updated_at, "updated_at") if updated_at is not None else created
        )
        if updated < created:
            raise InvalidUserStateError(
                "User updated_at cannot be earlier than created_at."
            )

        object.__setattr__(self, "_id", user_id)
        object.__setattr__(self, "_email", email)
        object.__setattr__(self, "_password_hash", password_hash)
        object.__setattr__(self, "_is_active", is_active)
        object.__setattr__(self, "_is_verified", is_verified)
        object.__setattr__(self, "_created_at", created)
        object.__setattr__(self, "_updated_at", updated)
        object.__setattr__(
            self,
            "_password_changed_at",
            _as_utc(password_changed_at, "password_changed_at")
            if password_changed_at is not None
            else None,
        )

    # Plain assignment is blocked so state changes go through the domain
    # methods below, which also maintain updated_at; those methods (and
    # __init__) write through object.__setattr__.
    def __setattr__(self, name: str, value: object) -> None:
        raise AttributeError("User state can only be changed through domain methods.")

    @classmethod
    def create(
        cls,
        email: Email,
        password_hash: PasswordHash | None,
        *,
        user_id: UserId | None = None,
        created_at: datetime | None = None,
    ) -> Self:
        timestamp = created_at if created_at is not None else _utc_now()
        return cls(
            user_id if user_id is not None else UserId.new(),
            email,
            password_hash,
            is_active=True,
            is_verified=False,
            created_at=timestamp,
            updated_at=timestamp,
        )

    @property
    def id(self) -> UserId:
        return self._id

    @property
    def email(self) -> Email:
        return self._email

    @property
    def password_hash(self) -> PasswordHash | None:
        """None for users who only sign in with Google."""
        return self._password_hash

    @property
    def password_changed_at(self) -> datetime | None:
        """When the user chose another password; None if they never did."""
        return self._password_changed_at

    @property
    def is_active(self) -> bool:
        return self._is_active

    @property
    def is_verified(self) -> bool:
        return self._is_verified

    @property
    def created_at(self) -> datetime:
        return self._created_at

    @property
    def updated_at(self) -> datetime:
        return self._updated_at

    def activate(self, *, at: datetime | None = None) -> None:
        self._set_active(True, at=at)

    def deactivate(self, *, at: datetime | None = None) -> None:
        self._set_active(False, at=at)

    def verify_email(self, *, at: datetime | None = None) -> None:
        if self._is_verified:
            return

        timestamp = self._transition_time(at)
        object.__setattr__(self, "_is_verified", True)
        object.__setattr__(self, "_updated_at", timestamp)

    def change_email(self, email: Email, *, at: datetime | None = None) -> None:
        """Set an address that has been confirmed to belong to the user."""
        if not isinstance(email, Email):
            raise InvalidUserStateError("User email must be an Email.")
        timestamp = self._transition_time(at)
        object.__setattr__(self, "_email", email)
        object.__setattr__(self, "_updated_at", timestamp)

    def change_password_hash(
        self,
        password_hash: PasswordHash,
        *,
        at: datetime | None = None,
    ) -> bool:
        """Set the hash of another password that the user has chosen."""
        if not self._replace_password_hash(password_hash, at=at):
            return False
        object.__setattr__(self, "_password_changed_at", self._updated_at)
        return True

    def upgrade_password_hash(
        self,
        password_hash: PasswordHash,
        *,
        at: datetime | None = None,
    ) -> bool:
        """Set a stronger hash of the same password."""
        return self._replace_password_hash(password_hash, at=at)

    def remove_password(self, *, at: datetime | None = None) -> None:
        """Leave the account without a password, because nobody knows whose it is."""
        if self._password_hash is None:
            return
        timestamp = self._transition_time(at)
        object.__setattr__(self, "_password_hash", None)
        object.__setattr__(self, "_updated_at", timestamp)

    def _replace_password_hash(
        self,
        password_hash: PasswordHash,
        *,
        at: datetime | None,
    ) -> bool:
        if not isinstance(password_hash, PasswordHash):
            raise InvalidUserStateError(
                "A replacement password hash must be a PasswordHash."
            )
        if self._password_hash == password_hash:
            return False

        timestamp = self._transition_time(at)
        object.__setattr__(self, "_password_hash", password_hash)
        object.__setattr__(self, "_updated_at", timestamp)
        return True

    def _set_active(self, active: bool, *, at: datetime | None) -> None:
        if self._is_active is active:
            return

        timestamp = self._transition_time(at)
        object.__setattr__(self, "_is_active", active)
        object.__setattr__(self, "_updated_at", timestamp)

    def _transition_time(self, at: datetime | None) -> datetime:
        timestamp = (
            _as_utc(at, "transition timestamp") if at is not None else _utc_now()
        )
        if timestamp < self._updated_at:
            raise InvalidUserStateError(
                "A user state transition cannot move updated_at backwards."
            )
        return timestamp

    def __eq__(self, other: object) -> bool:
        if not isinstance(other, User):
            return NotImplemented
        return self._id == other._id

    def __hash__(self) -> int:
        return hash(self._id)


def _utc_now() -> datetime:
    return datetime.now(UTC)


def _as_utc(value: datetime, field_name: str) -> datetime:
    if not isinstance(value, datetime) or value.utcoffset() is None:
        raise InvalidUserStateError(f"User {field_name} must be timezone-aware.")
    return value.astimezone(UTC)
