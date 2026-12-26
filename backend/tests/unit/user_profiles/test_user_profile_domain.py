from dataclasses import FrozenInstanceError
from datetime import UTC, datetime, timedelta
from inspect import iscoroutinefunction
from typing import get_type_hints
from uuid import UUID

import pytest

from src.modules.user_profiles.domain import (
    MAX_BIO_LENGTH,
    MAX_DISPLAY_NAME_LENGTH,
    InvalidUsernameError,
    InvalidUserProfileError,
    InvalidUserProfileIdError,
    Username,
    UsernameAlreadyExistsError,
    UserProfile,
    UserProfileDomainError,
    UserProfileId,
    UserProfileRepository,
)
from src.shared.domain import UserId

_USER_ID = UserId(UUID("123e4567-e89b-42d3-a456-426614174000"))
_PROFILE_ID = UserProfileId(UUID("223e4567-e89b-42d3-a456-426614174000"))
_AVATAR_ID = UUID("323e4567-e89b-42d3-a456-426614174000")
_CREATED_AT = datetime(2026, 1, 1, tzinfo=UTC)


@pytest.mark.parametrize(
    "value",
    ["", "ab", "a" * 31, "two-words", "cüb", "has space", "pla\u00a0yer"],
)
def test_username_rejects_values_outside_the_domain_policy(value: str) -> None:
    with pytest.raises(InvalidUsernameError):
        Username(value)


@pytest.mark.parametrize(
    ("value", "normalized"),
    [
        ("  player  ", "player"),
        ("\tPlayer_9\n", "player_9"),
        ("\u00a0Player\u00a0", "player"),
    ],
)
def test_username_trims_and_normalizes_case_insensitively(
    value: str, normalized: str
) -> None:
    first = Username(value)
    second = Username(normalized)

    assert first.value == normalized
    assert first == second
    assert hash(first) == hash(second)
    assert str(first) == normalized


@pytest.mark.parametrize("value", ["abc", "a" * 30])
def test_username_accepts_the_configured_length_boundaries(value: str) -> None:
    assert Username(value).value == value


def test_username_is_immutable_and_requires_a_string() -> None:
    username = Username("player")

    with pytest.raises(FrozenInstanceError):
        username.value = "other"  # type: ignore[misc]
    with pytest.raises(InvalidUsernameError):
        Username(None)  # type: ignore[arg-type]


def test_user_profile_id_accepts_only_uuid_v4_values() -> None:
    profile_id = UserProfileId.new()

    assert profile_id.value.version == 4
    assert UserProfileId.parse(str(profile_id)) == profile_id
    assert hash(profile_id) == hash(UserProfileId(profile_id.value))


@pytest.mark.parametrize(
    "value",
    ["not-a-uuid", "123e4567-e89b-12d3-a456-426614174000"],
)
def test_user_profile_id_rejects_invalid_or_non_v4_values(value: str) -> None:
    with pytest.raises(InvalidUserProfileIdError):
        UserProfileId.parse(value)


def test_user_profile_creation_sets_owner_fields_and_utc_timestamps() -> None:
    local_time = datetime.fromisoformat("2026-01-01T12:00:00+02:00")
    profile = UserProfile.create(
        _USER_ID,
        Username("  Speed_Cuber "),
        "Speed Cuber",
        profile_id=_PROFILE_ID,
        avatar_media_id=_AVATAR_ID,
        bio="Enjoys solving cubes.",
        created_at=local_time,
    )

    assert profile.id == _PROFILE_ID
    assert profile.user_id == _USER_ID
    assert profile.username == Username("speed_cuber")
    assert profile.display_name == "Speed Cuber"
    assert profile.avatar_media_id == _AVATAR_ID
    assert profile.bio == "Enjoys solving cubes."
    assert profile.created_at == datetime(2026, 1, 1, 10, tzinfo=UTC)
    assert profile.updated_at == profile.created_at
    assert profile.created_at.tzinfo is UTC


def test_user_profile_defaults_optional_profile_fields_to_none() -> None:
    profile = UserProfile.create(_USER_ID, Username("player"), "Player")

    assert profile.avatar_media_id is None
    assert profile.bio is None


def test_user_profile_rejects_invalid_values_and_timestamps() -> None:
    with pytest.raises(InvalidUserProfileError, match="owner"):
        UserProfile.create("user-id", Username("player"), "Player")  # type: ignore[arg-type]

    with pytest.raises(InvalidUserProfileError, match="timezone-aware"):
        UserProfile.create(
            _USER_ID,
            Username("player"),
            "Player",
            created_at=datetime(2026, 1, 1),
        )

    with pytest.raises(InvalidUserProfileError, match="earlier than"):
        UserProfile(
            _PROFILE_ID,
            _USER_ID,
            Username("player"),
            "Player",
            created_at=_CREATED_AT,
            updated_at=_CREATED_AT - timedelta(seconds=1),
        )

    with pytest.raises(InvalidUserProfileError, match="UUID v4"):
        UserProfile.create(
            _USER_ID,
            Username("player"),
            "Player",
            avatar_media_id=UUID("323e4567-e89b-12d3-a456-426614174000"),
        )


@pytest.mark.parametrize(
    "bio",
    ["x" * (MAX_BIO_LENGTH + 1), "bio with\x00nul", 42],
)
def test_user_profile_rejects_invalid_bio(bio: object) -> None:
    with pytest.raises(InvalidUserProfileError, match="bio"):
        UserProfile.create(_USER_ID, Username("player"), "Player", bio=bio)  # type: ignore[arg-type]

    profile = _new_profile()
    with pytest.raises(InvalidUserProfileError, match="bio"):
        profile.update_profile(
            Username("player"),
            "Player",
            avatar_media_id=None,
            bio=bio,  # type: ignore[arg-type]
            at=_CREATED_AT + timedelta(minutes=1),
        )
    assert profile.bio is None
    assert profile.updated_at == _CREATED_AT


def test_user_profile_accepts_bio_and_display_name_at_their_limits() -> None:
    profile = UserProfile.create(
        _USER_ID,
        Username("player"),
        "x" * MAX_DISPLAY_NAME_LENGTH,
        bio="y" * MAX_BIO_LENGTH,
    )

    assert len(profile.display_name) == MAX_DISPLAY_NAME_LENGTH
    assert profile.bio is not None
    assert len(profile.bio) == MAX_BIO_LENGTH


def test_user_profile_update_changes_profile_state_and_timestamp() -> None:
    profile = _new_profile()
    updated_at = _CREATED_AT + timedelta(minutes=1)

    profile.update_profile(
        Username("new_player"),
        "New Player",
        avatar_media_id=_AVATAR_ID,
        bio="New bio",
        at=updated_at,
    )

    assert profile.user_id == _USER_ID
    assert profile.username == Username("new_player")
    assert profile.display_name == "New Player"
    assert profile.avatar_media_id == _AVATAR_ID
    assert profile.bio == "New bio"
    assert profile.created_at == _CREATED_AT
    assert profile.updated_at == updated_at


def test_user_profile_repeated_update_is_idempotent() -> None:
    profile = _new_profile()
    profile.update_profile(
        Username("player"),
        "Player",
        avatar_media_id=None,
        bio=None,
        at=_CREATED_AT + timedelta(minutes=1),
    )

    assert profile.updated_at == _CREATED_AT


def test_user_profile_rejects_backward_update_without_changing_state() -> None:
    profile = _new_profile()
    profile.update_profile(
        Username("new_player"),
        "New Player",
        avatar_media_id=None,
        bio=None,
        at=_CREATED_AT + timedelta(minutes=1),
    )
    state = (
        profile.username,
        profile.display_name,
        profile.avatar_media_id,
        profile.bio,
        profile.updated_at,
    )

    with pytest.raises(InvalidUserProfileError, match="backwards"):
        profile.update_profile(
            Username("other_player"),
            "Other Player",
            avatar_media_id=_AVATAR_ID,
            bio="Changed",
            at=_CREATED_AT,
        )

    assert (
        profile.username,
        profile.display_name,
        profile.avatar_media_id,
        profile.bio,
        profile.updated_at,
    ) == state


def test_user_profile_state_is_read_only_and_equality_uses_identity() -> None:
    profile = _new_profile()
    same_identity = UserProfile.create(
        _USER_ID,
        Username("other"),
        "Other",
        profile_id=profile.id,
    )
    other_identity = _new_profile(profile_id=UserProfileId.new())

    with pytest.raises(AttributeError):
        profile.display_name = "Changed"  # type: ignore[misc]
    with pytest.raises(AttributeError, match="domain methods"):
        profile._display_name = "Changed"  # type: ignore[attr-defined]

    assert profile == same_identity
    assert hash(profile) == hash(same_identity)
    assert profile != other_identity
    assert len({profile, same_identity, other_identity}) == 2


def test_user_profile_repository_contract_uses_domain_types_and_async_operations() -> (
    None
):
    assert iscoroutinefunction(UserProfileRepository.get_by_id)
    assert get_type_hints(UserProfileRepository.get_by_id) == {
        "profile_id": UserProfileId,
        "return": UserProfile | None,
    }
    assert get_type_hints(UserProfileRepository.get_by_user_id) == {
        "user_id": UserId,
        "return": UserProfile | None,
    }
    assert iscoroutinefunction(UserProfileRepository.get_by_user_id_for_update)
    assert get_type_hints(UserProfileRepository.get_by_user_id_for_update) == {
        "user_id": UserId,
        "return": UserProfile | None,
    }
    assert get_type_hints(UserProfileRepository.get_by_username) == {
        "username": Username,
        "return": UserProfile | None,
    }
    assert get_type_hints(UserProfileRepository.add) == {
        "profile": UserProfile,
        "return": type(None),
    }
    assert get_type_hints(UserProfileRepository.update) == {
        "profile": UserProfile,
        "return": type(None),
    }


def test_user_profile_domain_exceptions_have_useful_messages() -> None:
    exception_types = (
        InvalidUserProfileIdError,
        InvalidUserProfileError,
        InvalidUsernameError,
        UsernameAlreadyExistsError,
    )

    assert all(
        issubclass(exception, UserProfileDomainError) for exception in exception_types
    )
    assert str(UsernameAlreadyExistsError()) == "Username is already in use."
    assert all(
        str(exception("domain failure")) == "domain failure"
        for exception in exception_types
    )


def _new_profile(*, profile_id: UserProfileId = _PROFILE_ID) -> UserProfile:
    return UserProfile.create(
        _USER_ID,
        Username("player"),
        "Player",
        profile_id=profile_id,
        created_at=_CREATED_AT,
    )


def test_others_see_a_profile_only_if_its_owner_and_no_administrator_objects() -> None:
    profile = UserProfile.create(UserId.new(), Username("cuber"), "Cuber")
    assert not profile.is_visible

    def show(is_public: bool | None) -> None:
        profile.update_profile(
            profile.username,
            profile.display_name,
            avatar_media_id=None,
            bio=None,
            is_public=is_public,
        )

    show(True)
    show(None)
    assert profile.is_visible

    profile.hide(datetime(2026, 12, 26, tzinfo=UTC))
    profile.hide(datetime(2026, 12, 27, tzinfo=UTC))
    assert profile.hidden_at == datetime(2026, 12, 26, tzinfo=UTC)
    assert profile.is_public and not profile.is_visible

    profile.unhide()
    assert profile.is_visible
