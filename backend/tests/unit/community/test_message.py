from datetime import UTC, datetime
from uuid import uuid4

import pytest

from src.modules.community.domain import (
    MAX_MESSAGE_LENGTH,
    InvalidMessageError,
    Message,
    Room,
    tidy,
)
from src.shared.domain import UserId


@pytest.mark.parametrize("text", ["", " \n", "a\x00b", "x" * (MAX_MESSAGE_LENGTH + 1)])
def test_a_message_needs_a_text(text: str) -> None:
    with pytest.raises(InvalidMessageError):
        Message(
            id=uuid4(),
            room=Room.GENERAL,
            author_id=UserId.new(),
            text=text,
            created_at=datetime.now(UTC),
        )


@pytest.mark.parametrize(
    ("text", "expected"),
    [
        ("One.\nTwo.", "One.\nTwo."),
        ("One.\r\nTwo.", "One.\nTwo."),
        ("One.\n\n \n\n\nTwo.\n\n\n", "One.\n\nTwo."),
    ],
)
def test_empty_lines_do_not_push_others_away(text: str, expected: str) -> None:
    assert tidy(text) == expected
