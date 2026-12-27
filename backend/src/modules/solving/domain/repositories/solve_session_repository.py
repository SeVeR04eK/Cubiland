from collections.abc import Sequence
from dataclasses import dataclass
from datetime import datetime
from typing import Protocol
from uuid import UUID

from src.modules.solving.domain.entities import SolveSession
from src.modules.solving.domain.puzzle import Puzzle
from src.shared.domain import UserId


@dataclass(frozen=True, slots=True, kw_only=True)
class SessionSummary:
    """The solves of a session in short."""

    solve_count: int
    # With the penalty; None without a solve that is not a DNF.
    best_ms: int | None
    # None without solves.
    last_solved_at: datetime | None


class SolveSessionRepository(Protocol):
    """Every method is limited to one user, except where it takes known ids."""

    async def list_sessions(
        self, user_id: UserId, *, limit: int, offset: int
    ) -> list[SolveSession]:
        """Return the sessions, newest first."""
        ...

    async def count_sessions(self, user_id: UserId) -> int: ...

    async def summarize(
        self, session_ids: Sequence[UUID]
    ) -> dict[UUID, SessionSummary]:
        """Return a summary per session. Sessions without solves are left out."""
        ...

    async def get_for_solve(
        self, user_id: UserId, session_id: UUID
    ) -> SolveSession | None:
        """Load a session and keep it from being deleted until the solve is saved."""
        ...

    async def get_oldest_for_solve(
        self, user_id: UserId, puzzle: Puzzle | None
    ) -> SolveSession | None:
        """Like ``get_for_solve``, for the oldest session, with a cube if given."""
        ...

    async def get_for_update(
        self, user_id: UserId, session_id: UUID
    ) -> SolveSession | None:
        """Load the session and lock it until the transaction ends."""
        ...

    async def lock_first_session(self, user_id: UserId) -> None:
        """Let only one transaction at a time create the user's first session."""
        ...

    async def add(self, session: SolveSession) -> None: ...

    async def update(self, session: SolveSession) -> None: ...

    async def list_in_folder(self, user_id: UserId, folder: str) -> list[SolveSession]:
        """Load the sessions of a folder and lock them until the transaction ends."""
        ...

    async def delete(self, user_id: UserId, session_id: UUID) -> bool:
        """Delete the session with its solves; return whether there was one."""
        ...
