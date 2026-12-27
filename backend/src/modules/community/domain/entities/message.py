import re
from dataclasses import dataclass
from datetime import datetime, timedelta
from enum import StrEnum
from uuid import UUID

from src.shared.domain import UserId

MAX_MESSAGE_LENGTH = 500
# Long enough to read up on something, and nothing stays for ever.
MESSAGES_KEPT_FOR = timedelta(days=90)

_EMPTY_LINES = re.compile(r"\n\s*\n")


class Room(StrEnum):
    """Where users write. Few rooms, so that they meet in them."""

    GENERAL = "GENERAL"
    QUESTIONS = "QUESTIONS"


class InvalidMessageError(ValueError):
    """Raised for a message without a text, or with one that is too long."""


@dataclass(frozen=True, slots=True, kw_only=True)
class Message:
    """What a user has written in a room. It is plain text and never changes."""

    id: UUID
    room: Room
    author_id: UserId
    text: str
    created_at: datetime

    def __post_init__(self) -> None:
        if not self.text.strip() or len(self.text) > MAX_MESSAGE_LENGTH:
            raise InvalidMessageError("The text of a message is missing or too long.")
        if "\x00" in self.text:
            raise InvalidMessageError("The text of a message is invalid.")


def tidy(text: str) -> str:
    """The text without lines that only push away what others have written."""
    return _EMPTY_LINES.sub("\n\n", text.replace("\r\n", "\n")).strip()
