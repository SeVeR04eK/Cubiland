from dataclasses import dataclass
from datetime import UTC, datetime
from uuid import UUID, uuid4

from src.modules.solving.application.exceptions import (
    SolveIdUnavailableError,
    SolveNotFoundError,
    SolveSessionNotFoundError,
)
from src.modules.solving.application.session_service import first_session
from src.modules.solving.application.unit_of_work import SolvingUnitOfWork
from src.modules.solving.domain import (
    Penalty,
    Puzzle,
    Solve,
    SolveChanges,
    SolveFilter,
    SolveSort,
    SortOrder,
)
from src.shared.domain import UserId


@dataclass(frozen=True, slots=True, kw_only=True)
class NewSolve:
    """A finished solve as the timer reports it.

    Without an ``id`` the server chooses one, and without a ``session_id`` the
    solve goes into the user's oldest session.
    """

    duration_ms: int
    solved_at: datetime
    penalty: Penalty = Penalty.NONE
    scramble: str | None = None
    step_ends_ms: tuple[int, ...] | None = None
    note: str | None = None
    reconstruction: str | None = None
    session_id: UUID | None = None
    id: UUID | None = None


@dataclass(frozen=True, slots=True)
class SavedSolve:
    solve: Solve
    # False when an earlier request had already saved it.
    created: bool


@dataclass(frozen=True, slots=True)
class SolvePage:
    items: list[Solve]
    total: int


class _SolveIdTakenError(Exception):
    """Rolls back a save whose id is already stored."""

    def __init__(self, solve_id: UUID) -> None:
        super().__init__(solve_id)
        self.solve_id = solve_id


class SolveService:
    """Use cases for the authenticated user's own solves.

    Callers pass the ``UserId`` they authenticated. A solve of another user is
    reported exactly like one that does not exist.
    """

    def __init__(self, unit_of_work: SolvingUnitOfWork) -> None:
        self._unit_of_work = unit_of_work

    async def save_solve(self, user_id: UserId, new: NewSolve) -> SavedSolve:
        """Save a solve once, however often the same id is sent.

        A client that got no answer cannot know whether its solve was saved. It
        sends the solve again with the same id and gets the stored one back.
        """
        try:
            return await self._save(user_id, new)
        except _SolveIdTakenError as error:
            # Rolled back first, so that a session created for this solve is
            # not left behind empty.
            stored = await self._unit_of_work.solves.get(user_id, error.solve_id)
            if stored is None:
                raise SolveIdUnavailableError() from None
            return SavedSolve(stored, created=False)

    async def _save(self, user_id: UserId, new: NewSolve) -> SavedSolve:
        async with self._unit_of_work.transaction() as work:
            if new.id is not None:
                # Before the session is checked, so that a repeated request is
                # answered even if it names a session incorrectly.
                stored = await work.solves.get(user_id, new.id)
                if stored is not None:
                    return SavedSolve(stored, created=False)

            if new.session_id is None:
                # Without a session, the timer scrambles the usual cube.
                session = await first_session(work, user_id, Puzzle.CUBE_3)
            else:
                chosen = await work.sessions.get_for_solve(user_id, new.session_id)
                if chosen is None:
                    raise SolveSessionNotFoundError()
                session = chosen

            now = datetime.now(UTC)
            solve = Solve(
                id=new.id if new.id is not None else uuid4(),
                user_id=user_id,
                session_id=session.id,
                duration_ms=new.duration_ms,
                penalty=new.penalty,
                scramble=new.scramble,
                step_ends_ms=new.step_ends_ms,
                note=new.note,
                reconstruction=new.reconstruction,
                solved_at=new.solved_at,
                created_at=now,
                updated_at=now,
            )
            if not await work.solves.add(solve):
                # Taken after the check above by the same request sent twice at
                # once, or it is another user's.
                raise _SolveIdTakenError(solve.id)
            return SavedSolve(solve, created=True)

    async def list_solves(
        self,
        user_id: UserId,
        solve_filter: SolveFilter,
        *,
        sort_by: SolveSort,
        sort_order: SortOrder,
        limit: int,
        offset: int,
    ) -> SolvePage:
        solves = self._unit_of_work.solves
        return SolvePage(
            items=await solves.list_solves(
                user_id,
                solve_filter,
                sort_by=sort_by,
                sort_order=sort_order,
                limit=limit,
                offset=offset,
            ),
            total=await solves.count_solves(user_id, solve_filter),
        )

    async def get_solve(self, user_id: UserId, solve_id: UUID) -> Solve:
        solve = await self._unit_of_work.solves.get(user_id, solve_id)
        if solve is None:
            raise SolveNotFoundError()
        return solve

    async def update_solve(
        self, user_id: UserId, solve_id: UUID, changes: SolveChanges
    ) -> Solve:
        async with self._unit_of_work.transaction() as work:
            # Locked so that the solve cannot be deleted before it is updated.
            solve = await work.solves.get_for_update(user_id, solve_id)
            if solve is None:
                raise SolveNotFoundError()
            solve = solve.changed(changes, datetime.now(UTC))
            await work.solves.update(solve)
        return solve

    async def delete_solve(self, user_id: UserId, solve_id: UUID) -> None:
        async with self._unit_of_work.transaction() as work:
            if not await work.solves.delete(user_id, solve_id):
                raise SolveNotFoundError()
