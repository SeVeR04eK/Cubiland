from dataclasses import dataclass
from datetime import UTC, datetime
from uuid import UUID, uuid4

from src.modules.solving.application.exceptions import (
    SessionFolderNotFoundError,
    SolveSessionNotFoundError,
)
from src.modules.solving.application.unit_of_work import SolvingUnitOfWork
from src.modules.solving.domain import (
    FIRST_SESSION_NAME,
    Puzzle,
    SessionChanges,
    SessionSummary,
    SolveSession,
)
from src.shared.domain import UserId

_WITHOUT_SOLVES = SessionSummary(solve_count=0, best_ms=None, last_solved_at=None)


@dataclass(frozen=True, slots=True)
class SessionOverview:
    session: SolveSession
    summary: SessionSummary = _WITHOUT_SOLVES


@dataclass(frozen=True, slots=True)
class SessionPage:
    items: list[SessionOverview]
    total: int


class SolveSessionService:
    """Use cases for the authenticated user's own solve sessions."""

    def __init__(self, unit_of_work: SolvingUnitOfWork) -> None:
        self._unit_of_work = unit_of_work

    async def list_sessions(
        self, user_id: UserId, *, limit: int, offset: int
    ) -> SessionPage:
        """Return the sessions, newest first, creating the first if there is none.

        A user therefore always has a session to solve in, also after deleting
        the last one.
        """
        async with self._unit_of_work.transaction() as work:
            await first_session(work, user_id)
            sessions = await work.sessions.list_sessions(
                user_id, limit=limit, offset=offset
            )
            summaries = await work.sessions.summarize([item.id for item in sessions])
            return SessionPage(
                items=[
                    SessionOverview(session, summaries.get(session.id, _WITHOUT_SOLVES))
                    for session in sessions
                ],
                total=await work.sessions.count_sessions(user_id),
            )

    async def create_session(
        self, user_id: UserId, name: str, puzzle: Puzzle
    ) -> SessionOverview:
        session = _new_session(user_id, name, puzzle)
        async with self._unit_of_work.transaction() as work:
            await work.sessions.add(session)
        return SessionOverview(session)

    async def change_session(
        self, user_id: UserId, session_id: UUID, changes: SessionChanges
    ) -> SessionOverview:
        async with self._unit_of_work.transaction() as work:
            session = await work.sessions.get_for_update(user_id, session_id)
            if session is None:
                raise SolveSessionNotFoundError()
            session = session.changed(changes, datetime.now(UTC))
            await work.sessions.update(session)
            summaries = await work.sessions.summarize([session.id])
        return SessionOverview(session, summaries.get(session.id, _WITHOUT_SOLVES))

    async def move_folder(
        self, user_id: UserId, folder: str, to_folder: str | None
    ) -> None:
        """Put the sessions of a folder into another one, or with None into none.

        A folder is only a name, so this renames it, or joins it with one that
        has the new name already.
        """
        async with self._unit_of_work.transaction() as work:
            sessions = await work.sessions.list_in_folder(user_id, folder)
            if not sessions:
                raise SessionFolderNotFoundError()
            now = datetime.now(UTC)
            for session in sessions:
                moved = session.changed({"folder": to_folder}, now)
                await work.sessions.update(moved)

    async def delete_session(self, user_id: UserId, session_id: UUID) -> None:
        """Delete the session and every solve in it."""
        async with self._unit_of_work.transaction() as work:
            if not await work.sessions.delete(user_id, session_id):
                raise SolveSessionNotFoundError()


async def first_session(
    work: SolvingUnitOfWork, user_id: UserId, puzzle: Puzzle | None = None
) -> SolveSession:
    """Return the user's oldest session, of one cube if it is given.

    If there is none, it is created for that cube, or for the 3×3×3.
    """
    session = await work.sessions.get_oldest_for_solve(user_id, puzzle)
    if session is not None:
        return session
    # Two requests can both find no session, for example from two tabs. The
    # second waits for the lock and then has to look again.
    await work.sessions.lock_first_session(user_id)
    session = await work.sessions.get_oldest_for_solve(user_id, puzzle)
    if session is None:
        session = _new_session(user_id, FIRST_SESSION_NAME, puzzle or Puzzle.CUBE_3)
        await work.sessions.add(session)
    return session


def _new_session(user_id: UserId, name: str, puzzle: Puzzle) -> SolveSession:
    now = datetime.now(UTC)
    return SolveSession(
        id=uuid4(),
        user_id=user_id,
        name=name,
        puzzle=puzzle,
        created_at=now,
        updated_at=now,
    )
