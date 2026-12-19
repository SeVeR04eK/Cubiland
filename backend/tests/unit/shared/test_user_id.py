from dataclasses import FrozenInstanceError
from uuid import UUID

import pytest

from src.shared.domain import (
    DomainError,
    InvalidUserIdError,
    SharedDomainError,
    UserId,
)


def test_user_id_accepts_only_uuid_v4_values() -> None:
    user_id = UserId.new()

    assert user_id.value.version == 4
    assert UserId.parse(str(user_id)) == user_id
    assert hash(user_id) == hash(UserId(user_id.value))
    assert str(user_id) == str(user_id.value)


@pytest.mark.parametrize(
    "value",
    ["not-a-uuid", "123e4567-e89b-12d3-a456-426614174000"],
)
def test_user_id_rejects_invalid_or_non_v4_values(value: str) -> None:
    with pytest.raises(InvalidUserIdError):
        UserId.parse(value)


def test_user_id_rejects_non_uuid_values() -> None:
    with pytest.raises(InvalidUserIdError):
        UserId("123e4567-e89b-42d3-a456-426614174000")  # type: ignore[arg-type]


def test_user_id_is_immutable() -> None:
    user_id = UserId.new()

    with pytest.raises(FrozenInstanceError):
        user_id.value = UUID("123e4567-e89b-42d3-a456-426614174000")  # type: ignore[misc]


def test_shared_kernel_errors_share_a_base() -> None:
    assert issubclass(InvalidUserIdError, SharedDomainError)
    assert issubclass(SharedDomainError, DomainError)
    assert str(InvalidUserIdError("bad id")) == "bad id"
