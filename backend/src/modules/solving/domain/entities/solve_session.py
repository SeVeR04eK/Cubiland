from dataclasses import dataclass, replace
from datetime import datetime
from uuid import UUID

from src.modules.solving.domain.exceptions import InvalidSolveSessionError
from src.shared.domain import UserId

# Matches the column length in SolveSessionModel.
MAX_SESSION_NAME_LENGTH = 50
FIRST_SESSION_NAME = "Session 1"


@dataclass(frozen=True, slots=True, kw_only=True)
class SolveSession:
    """A user's named group of solves. Deleting it deletes its solves."""

    id: UUID
    user_id: UserId
    name: str
    created_at: datetime
    updated_at: datetime

    def __post_init__(self) -> None:
        # PostgreSQL text columns cannot store NUL characters.
        if (
            not self.name.strip()
            or len(self.name) > MAX_SESSION_NAME_LENGTH
            or "\x00" in self.name
        ):
            raise InvalidSolveSessionError(
                "The session name is empty, too long or invalid."
            )

    def renamed(self, name: str, at: datetime) -> SolveSession:
        if name == self.name:
            return self
        # A server clock that was set back must not move updated_at backwards.
        return replace(self, name=name, updated_at=max(at, self.updated_at))
