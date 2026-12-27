from dataclasses import dataclass, replace
from datetime import datetime
from typing import TypedDict
from uuid import UUID

from src.modules.solving.domain.exceptions import InvalidSolveSessionError
from src.modules.solving.domain.puzzle import Puzzle
from src.shared.domain import UserId

# These match the column lengths in SolveSessionModel.
MAX_SESSION_NAME_LENGTH = 50
MAX_FOLDER_NAME_LENGTH = 50
FIRST_SESSION_NAME = "Session 1"


class SessionChanges(TypedDict, total=False):
    """What the user may change about a session. What is missing stays as it is."""

    name: str
    folder: str | None


@dataclass(frozen=True, slots=True, kw_only=True)
class SolveSession:
    """A user's named group of solves. Deleting it deletes its solves.

    ``folder`` names the folder that the user has put it into, if any. ``puzzle``
    stays the same, because the solves of a session are compared with each other.
    """

    id: UUID
    user_id: UserId
    name: str
    created_at: datetime
    updated_at: datetime
    folder: str | None = None
    puzzle: Puzzle = Puzzle.CUBE_3

    def __post_init__(self) -> None:
        if not _is_name(self.name, MAX_SESSION_NAME_LENGTH):
            raise InvalidSolveSessionError(
                "The session name is empty, too long or invalid."
            )
        if self.folder is not None and not _is_name(
            self.folder, MAX_FOLDER_NAME_LENGTH
        ):
            raise InvalidSolveSessionError(
                "The folder name is empty, too long or invalid."
            )

    def changed(self, changes: SessionChanges, at: datetime) -> SolveSession:
        changed = replace(self, **changes)
        if changed == self:
            return self
        # A server clock that was set back must not move updated_at backwards.
        return replace(changed, updated_at=max(at, self.updated_at))


def _is_name(name: str, longest: int) -> bool:
    # PostgreSQL text columns cannot store NUL characters.
    return bool(name.strip()) and len(name) <= longest and "\x00" not in name
