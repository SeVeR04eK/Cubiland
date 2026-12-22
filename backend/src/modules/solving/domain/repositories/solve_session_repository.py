from collections.abc import Sequence
from typing import Protocol
from uuid import UUID

from src.modules.solving.domain.entities import SolveSession
from src.shared.domain import UserId


class SolveSessionRepository(Protocol):
    """Every method is limited to one user, except where it takes known ids."""

    async def list_sessions(
        self, user_id: UserId, *, limit: int, offset: int
    ) -> list[SolveSession]:
        """Return the sessions, newest first."""
        ...

    async def count_sessions(self, user_id: UserId) -> int: ...

    async def count_solves(self, session_ids: Sequence[UUID]) -> dict[UUID, int]:
        """Return the solves per session. Sessions without any are left out."""
        ...

    async def get_for_solve(
        self, user_id: UserId, session_id: UUID
    ) -> SolveSession | None:
        """Load a session and keep it from being deleted until the solve is saved."""
        ...

    async def get_oldest_for_solve(self, user_id: UserId) -> SolveSession | None:
        """Like ``get_for_solve``, for the user's oldest session."""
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

    async def delete(self, user_id: UserId, session_id: UUID) -> bool:
        """Delete the session with its solves; return whether there was one."""
        ...
