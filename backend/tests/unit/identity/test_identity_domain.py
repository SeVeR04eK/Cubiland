from dataclasses import FrozenInstanceError
from datetime import UTC, datetime, timedelta
from inspect import iscoroutinefunction
from typing import get_type_hints
from uuid import UUID

import pytest

from src.modules.identity.domain import (
    DomainError,
    Email,
    EmailAlreadyExistsError,
    InvalidEmailError,
    InvalidPasswordHashError,
    InvalidUserIdError,
    InvalidUserStateError,
    PasswordHash,
    User,
    UserId,
    UserNotFoundError,
    UserRepository,
)
from src.modules.user_profiles.domain.value_objects.username import Username

_ARGON2ID_HASH = "$argon2id$v=19$m=65536,t=3,p=4$c2FsdA$aGFzaA"
_USER_ID = UserId(UUID("123e4567-e89b-42d3-a456-426614174000"))
_CREATED_AT = datetime(2026, 1, 1, tzinfo=UTC)


@pytest.mark.parametrize(
    "value",
    [
        "",
        "no-at-sign.example",
        "missing-domain@example",
        "missing-local@.example",
        "two@@example.com",
        "user name@example.com",
        "user..name@example.com",
        "user@example..com",
        "x" * 250 + "@example.com",
    ],
)
def test_email_rejects_malformed_values(value: str) -> None:
    with pytest.raises(InvalidEmailError):
        Email(value)


def test_email_normalizes_and_compares_case_insensitively() -> None:
    first = Email("  Player.One@Example.COM ")
    second = Email("player.one@example.com")

    assert first.value == "player.one@example.com"
    assert first == second
    assert hash(first) == hash(second)
    assert str(first) == first.value


def test_user_id_accepts_only_uuid_v4_values() -> None:
    user_id = UserId.new()

    assert user_id.value.version == 4
    assert UserId.parse(str(user_id)) == user_id
    assert hash(user_id) == hash(UserId(user_id.value))


@pytest.mark.parametrize(
    "value",
    ["not-a-uuid", "123e4567-e89b-12d3-a456-426614174000"],
)
def test_user_id_rejects_invalid_or_non_v4_values(value: str) -> None:
    with pytest.raises(InvalidUserIdError):
        UserId.parse(value)


def test_user_id_is_immutable() -> None:
    user_id = UserId.new()

    with pytest.raises(FrozenInstanceError):
        user_id.value = UUID("123e4567-e89b-42d3-a456-426614174000")  # type: ignore[misc]


def test_password_hash_accepts_opaque_non_empty_hash_values() -> None:
    password_hash = PasswordHash(_ARGON2ID_HASH)
    equal_hash = PasswordHash(_ARGON2ID_HASH)
    another_encoding = PasswordHash("opaque-hash-value")

    assert password_hash.value == _ARGON2ID_HASH
    assert password_hash == equal_hash
    assert hash(password_hash) == hash(equal_hash)
    assert another_encoding.value == "opaque-hash-value"
    assert _ARGON2ID_HASH not in repr(password_hash)
    assert _ARGON2ID_HASH not in str(password_hash)


@pytest.mark.parametrize("value", ["", " ", "\t\n"])
def test_password_hash_rejects_empty_values(value: str) -> None:
    with pytest.raises(InvalidPasswordHashError):
        PasswordHash(value)


def test_password_hash_rejects_non_string_values() -> None:
    with pytest.raises(InvalidPasswordHashError):
        PasswordHash(None)  # type: ignore[arg-type]


def test_value_objects_are_immutable() -> None:
    email = Email("player@example.com")
    password_hash = PasswordHash(_ARGON2ID_HASH)

    with pytest.raises(FrozenInstanceError):
        email.value = "other@example.com"  # type: ignore[misc]
    with pytest.raises(FrozenInstanceError):
        password_hash.value = _ARGON2ID_HASH  # type: ignore[misc]


def test_user_creation_sets_identity_defaults_and_utc_timestamps() -> None:
    local_time = datetime.fromisoformat("2026-01-01T12:00:00+02:00")
    user = User.create(
        Email("player@example.com"),
        PasswordHash(_ARGON2ID_HASH),
        created_at=local_time,
    )

    assert isinstance(user.id, UserId)
    assert user.email == Email("player@example.com")
    assert user.password_hash == PasswordHash(_ARGON2ID_HASH)
    assert user.is_active is True
    assert user.is_verified is False
    assert user.created_at == datetime(2026, 1, 1, 10, tzinfo=UTC)
    assert user.updated_at == user.created_at
    assert user.created_at.tzinfo is UTC


def test_user_requires_domain_types_and_boolean_account_state() -> None:
    with pytest.raises(InvalidUserStateError, match="User id"):
        User(
            "user-id",  # type: ignore[arg-type]
            Email("player@example.com"),
            PasswordHash(_ARGON2ID_HASH),
        )

    with pytest.raises(InvalidUserStateError, match="boolean"):
        User(
            _USER_ID,
            Email("player@example.com"),
            PasswordHash(_ARGON2ID_HASH),
            is_active=1,  # type: ignore[arg-type]
        )


def test_user_rejects_naive_or_inconsistent_timestamps() -> None:
    with pytest.raises(InvalidUserStateError, match="timezone-aware"):
        User.create(
            Email("player@example.com"),
            PasswordHash(_ARGON2ID_HASH),
            created_at=datetime(2026, 1, 1),
        )

    with pytest.raises(InvalidUserStateError, match="earlier than"):
        User(
            _USER_ID,
            Email("player@example.com"),
            PasswordHash(_ARGON2ID_HASH),
            created_at=_CREATED_AT,
            updated_at=_CREATED_AT - timedelta(seconds=1),
        )

    with pytest.raises(InvalidUserStateError, match="timezone-aware"):
        User.create(
            Email("player@example.com"),
            PasswordHash(_ARGON2ID_HASH),
            created_at=0,  # type: ignore[arg-type]
        )


def test_user_exposes_read_only_state() -> None:
    user = _new_user()

    with pytest.raises(AttributeError):
        user.is_active = False  # type: ignore[misc]

    with pytest.raises(AttributeError):
        user.email = Email("other@example.com")  # type: ignore[misc]

    with pytest.raises(AttributeError, match="domain methods"):
        user._is_active = False  # type: ignore[attr-defined]

    assert user.is_active is True


def test_user_rejects_arbitrary_attributes() -> None:
    user = _new_user()

    with pytest.raises(AttributeError, match="domain methods"):
        user.unexpected_attribute = "value"  # type: ignore[attr-defined]


def test_email_verification_is_one_way_and_idempotent() -> None:
    user = _new_user()
    verified_at = _CREATED_AT + timedelta(minutes=1)
    original_state = (
        user.id,
        user.email,
        user.password_hash,
        user.is_active,
        user.created_at,
    )

    user.verify_email(at=verified_at)

    assert user.is_verified is True
    assert user.updated_at == verified_at
    assert (
        user.id,
        user.email,
        user.password_hash,
        user.is_active,
        user.created_at,
    ) == original_state
    user.verify_email(at=verified_at + timedelta(minutes=1))
    assert user.updated_at == verified_at


def test_activation_and_deactivation_update_utc_timestamp_once() -> None:
    user = _new_user()
    original_state = (
        user.id,
        user.email,
        user.password_hash,
        user.is_verified,
        user.created_at,
    )
    deactivated_at = _CREATED_AT + timedelta(minutes=1)
    reactivated_at = _CREATED_AT + timedelta(minutes=2)

    user.deactivate(at=deactivated_at)
    assert user.is_active is False
    assert user.updated_at == deactivated_at
    assert (
        user.id,
        user.email,
        user.password_hash,
        user.is_verified,
        user.created_at,
    ) == original_state

    user.deactivate(at=deactivated_at + timedelta(minutes=1))
    assert user.updated_at == deactivated_at
    assert (
        user.id,
        user.email,
        user.password_hash,
        user.is_verified,
        user.created_at,
    ) == original_state

    user.activate(at=reactivated_at)
    assert user.is_active is True
    assert user.updated_at == reactivated_at
    assert (
        user.id,
        user.email,
        user.password_hash,
        user.is_verified,
        user.created_at,
    ) == original_state


def test_user_rejects_state_transition_that_moves_timestamp_backwards() -> None:
    user = _new_user()
    user.deactivate(at=_CREATED_AT + timedelta(minutes=1))
    state_before_failed_transition = (
        user.id,
        user.email,
        user.password_hash,
        user.is_active,
        user.is_verified,
        user.created_at,
        user.updated_at,
    )

    with pytest.raises(InvalidUserStateError, match="backwards"):
        user.activate(at=_CREATED_AT)

    assert (
        user.id,
        user.email,
        user.password_hash,
        user.is_active,
        user.is_verified,
        user.created_at,
        user.updated_at,
    ) == state_before_failed_transition


def test_users_compare_and_hash_by_stable_identity() -> None:
    first = _new_user()
    same_identity = User.create(
        Email("other@example.com"),
        PasswordHash(_ARGON2ID_HASH),
        user_id=first.id,
    )
    different_identity = User.create(
        Email("different@example.com"),
        PasswordHash(_ARGON2ID_HASH),
        created_at=_CREATED_AT,
    )

    assert first == same_identity
    assert hash(first) == hash(same_identity)
    assert first != different_identity
    assert len({first, same_identity, different_identity}) == 2


def test_identity_repository_contract_uses_domain_types_and_async_operations() -> None:
    assert iscoroutinefunction(UserRepository.get_by_id)
    assert get_type_hints(UserRepository.get_by_id) == {
        "user_id": UserId,
        "return": User | None,
    }
    assert get_type_hints(UserRepository.get_by_email) == {
        "email": Email,
        "return": User | None,
    }
    assert get_type_hints(UserRepository.get_by_username) == {
        "username": Username,
        "return": User | None,
    }
    assert get_type_hints(UserRepository.add) == {"user": User, "return": type(None)}
    assert get_type_hints(UserRepository.update) == {
        "user": User,
        "return": type(None),
    }
    assert get_type_hints(UserRepository.delete) == {
        "user_id": UserId,
        "return": type(None),
    }


def test_identity_exceptions_share_a_domain_base() -> None:
    exception_types = (
        InvalidUserIdError,
        InvalidEmailError,
        InvalidPasswordHashError,
        InvalidUserStateError,
        UserNotFoundError,
        EmailAlreadyExistsError,
    )

    assert all(issubclass(exception, DomainError) for exception in exception_types)
    assert all(
        str(exception("domain failure")) == "domain failure"
        for exception in exception_types
    )
    assert str(UserNotFoundError()) == "User was not found."
    assert str(EmailAlreadyExistsError()) == "Email address is already in use."


def _new_user() -> User:
    return User.create(
        Email("player@example.com"),
        PasswordHash(_ARGON2ID_HASH),
        user_id=_USER_ID,
        created_at=_CREATED_AT,
    )
