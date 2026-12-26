from datetime import UTC, datetime
from typing import Self
from uuid import UUID

from src.modules.user_profiles.domain.exceptions import InvalidUserProfileError
from src.modules.user_profiles.domain.value_objects.user_profile_id import UserProfileId
from src.modules.user_profiles.domain.value_objects.username import Username
from src.shared.domain import UserId

# Matches the String(30) column of UserProfileModel.display_name, and the limit
# of the registration request in Identity.
MAX_DISPLAY_NAME_LENGTH = 30
# The bio column is unbounded text; this rule is the only limit on it.
MAX_BIO_LENGTH = 500


class UserProfile:
    _id: UserProfileId
    _user_id: UserId
    _username: Username
    _display_name: str
    _avatar_media_id: UUID | None
    _bio: str | None
    _is_public: bool
    _hidden_at: datetime | None
    _created_at: datetime
    _updated_at: datetime

    __slots__ = (
        "_avatar_media_id",
        "_bio",
        "_created_at",
        "_display_name",
        "_hidden_at",
        "_id",
        "_is_public",
        "_updated_at",
        "_user_id",
        "_username",
    )

    def __init__(
        self,
        profile_id: UserProfileId,
        user_id: UserId,
        username: Username,
        display_name: str,
        *,
        avatar_media_id: UUID | None = None,
        bio: str | None = None,
        is_public: bool = False,
        hidden_at: datetime | None = None,
        created_at: datetime | None = None,
        updated_at: datetime | None = None,
    ) -> None:
        if not isinstance(profile_id, UserProfileId):
            raise InvalidUserProfileError("Profile id must be a UserProfileId.")
        if not isinstance(user_id, UserId):
            raise InvalidUserProfileError("Profile owner must be a UserId.")
        if not isinstance(username, Username):
            raise InvalidUserProfileError("Profile username must be a Username.")
        _validate_profile_fields(display_name, avatar_media_id, bio)

        timestamp = _utc_now()
        created = (
            _as_utc(created_at, "created_at") if created_at is not None else timestamp
        )
        updated = (
            _as_utc(updated_at, "updated_at") if updated_at is not None else created
        )
        if updated < created:
            raise InvalidUserProfileError(
                "Profile updated_at cannot be earlier than created_at."
            )

        object.__setattr__(self, "_id", profile_id)
        object.__setattr__(self, "_user_id", user_id)
        object.__setattr__(self, "_username", username)
        object.__setattr__(self, "_display_name", display_name)
        object.__setattr__(self, "_avatar_media_id", avatar_media_id)
        object.__setattr__(self, "_bio", bio)
        object.__setattr__(self, "_is_public", is_public)
        object.__setattr__(self, "_hidden_at", hidden_at)
        object.__setattr__(self, "_created_at", created)
        object.__setattr__(self, "_updated_at", updated)

    def __setattr__(self, name: str, value: object) -> None:
        raise AttributeError(
            "UserProfile state can only be changed through domain methods."
        )

    @classmethod
    def create(
        cls,
        user_id: UserId,
        username: Username,
        display_name: str,
        *,
        profile_id: UserProfileId | None = None,
        avatar_media_id: UUID | None = None,
        bio: str | None = None,
        created_at: datetime | None = None,
    ) -> Self:
        timestamp = created_at if created_at is not None else _utc_now()
        return cls(
            profile_id if profile_id is not None else UserProfileId.new(),
            user_id,
            username,
            display_name,
            avatar_media_id=avatar_media_id,
            bio=bio,
            created_at=timestamp,
            updated_at=timestamp,
        )

    @property
    def id(self) -> UserProfileId:
        return self._id

    @property
    def user_id(self) -> UserId:
        return self._user_id

    @property
    def username(self) -> Username:
        return self._username

    @property
    def display_name(self) -> str:
        return self._display_name

    @property
    def avatar_media_id(self) -> UUID | None:
        return self._avatar_media_id

    @property
    def bio(self) -> str | None:
        return self._bio

    @property
    def is_public(self) -> bool:
        """Whether the user wants others to see the profile."""
        return self._is_public

    @property
    def hidden_at(self) -> datetime | None:
        """When an administrator hid the profile, whatever the user wants."""
        return self._hidden_at

    @property
    def is_visible(self) -> bool:
        """Whether others see the profile, and the user's name anywhere."""
        return self._is_public and self._hidden_at is None

    @property
    def created_at(self) -> datetime:
        return self._created_at

    @property
    def updated_at(self) -> datetime:
        return self._updated_at

    def update_profile(
        self,
        username: Username,
        display_name: str,
        *,
        avatar_media_id: UUID | None,
        bio: str | None,
        is_public: bool | None = None,
        at: datetime | None = None,
    ) -> None:
        """Replace what the user can change. Without ``is_public`` that stays."""
        if not isinstance(username, Username):
            raise InvalidUserProfileError("Profile username must be a Username.")
        _validate_profile_fields(display_name, avatar_media_id, bio)

        public = self._is_public if is_public is None else is_public
        new_state = (username, display_name, avatar_media_id, bio, public)
        current_state = (
            self._username,
            self._display_name,
            self._avatar_media_id,
            self._bio,
            self._is_public,
        )
        if new_state == current_state:
            return

        timestamp = _as_utc(at, "update timestamp") if at is not None else _utc_now()
        if timestamp < self._updated_at:
            raise InvalidUserProfileError(
                "A profile update cannot move updated_at backwards."
            )

        object.__setattr__(self, "_username", username)
        object.__setattr__(self, "_display_name", display_name)
        object.__setattr__(self, "_avatar_media_id", avatar_media_id)
        object.__setattr__(self, "_bio", bio)
        object.__setattr__(self, "_is_public", public)
        object.__setattr__(self, "_updated_at", timestamp)

    def hide(self, at: datetime) -> None:
        """Hide the profile from others. The user cannot undo it."""
        if self._hidden_at is None:
            object.__setattr__(self, "_hidden_at", _as_utc(at, "hidden_at"))

    def unhide(self) -> None:
        object.__setattr__(self, "_hidden_at", None)

    def __eq__(self, other: object) -> bool:
        if not isinstance(other, UserProfile):
            return NotImplemented
        return self._id == other._id

    def __hash__(self) -> int:
        return hash(self._id)


def _validate_profile_fields(
    display_name: object,
    avatar_media_id: object,
    bio: object,
) -> None:
    # PostgreSQL text columns cannot store NUL characters; rejecting them here
    # keeps such input a validation error instead of a database failure.
    if not isinstance(display_name, str):
        raise InvalidUserProfileError("Profile display name must be a string.")
    if len(display_name) > MAX_DISPLAY_NAME_LENGTH or "\x00" in display_name:
        raise InvalidUserProfileError("Profile display name is invalid.")
    if avatar_media_id is not None and (
        not isinstance(avatar_media_id, UUID) or avatar_media_id.version != 4
    ):
        raise InvalidUserProfileError("Avatar media id must be a UUID v4 or None.")
    if bio is not None:
        if not isinstance(bio, str):
            raise InvalidUserProfileError("Profile bio must be a string or None.")
        if len(bio) > MAX_BIO_LENGTH or "\x00" in bio:
            raise InvalidUserProfileError("Profile bio is invalid.")


def _utc_now() -> datetime:
    return datetime.now(UTC)


def _as_utc(value: datetime, field_name: str) -> datetime:
    if not isinstance(value, datetime) or value.utcoffset() is None:
        raise InvalidUserProfileError(f"Profile {field_name} must be timezone-aware.")
    return value.astimezone(UTC)
