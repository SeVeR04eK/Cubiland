from dataclasses import dataclass
from datetime import datetime
from uuid import UUID

from src.shared.domain import UserId

MAX_REPORT_LENGTH = 500


class InvalidReportError(ValueError):
    """Raised for a report without a text, or about oneself."""


@dataclass(frozen=True, slots=True, kw_only=True)
class ReportedMessage:
    """A copy, because its author can delete the message meanwhile."""

    id: UUID
    text: str


@dataclass(frozen=True, slots=True, kw_only=True)
class Report:
    """What a user finds wrong with the profile or a message of another.

    It exists until an administrator has dealt with it.
    """

    id: UUID
    reporter_id: UserId
    reported_id: UserId
    text: str
    created_at: datetime
    # None if it is about the profile.
    message: ReportedMessage | None = None

    def __post_init__(self) -> None:
        if not self.text.strip() or len(self.text) > MAX_REPORT_LENGTH:
            raise InvalidReportError("The text of a report is missing or too long.")
        if "\x00" in self.text:
            raise InvalidReportError("The text of a report is invalid.")
        if self.reporter_id == self.reported_id:
            raise InvalidReportError("Nobody can report themself.")
