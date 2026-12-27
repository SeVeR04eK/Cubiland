from collections import Counter
from collections.abc import Sequence
from dataclasses import dataclass
from datetime import UTC, datetime
from uuid import UUID, uuid4

from src.modules.solving.application.exceptions import SolveSessionNotFoundError
from src.modules.solving.application.unit_of_work import SolvingUnitOfWork
from src.modules.solving.domain import Penalty, Solve
from src.shared.domain import UserId


@dataclass(frozen=True, slots=True, kw_only=True)
class ImportedSolve:
    """A solve as another timer has written it into a file."""

    duration_ms: int
    solved_at: datetime
    penalty: Penalty = Penalty.NONE
    scramble: str | None = None
    step_ends_ms: tuple[int, ...] | None = None
    note: str | None = None


class SolveImportService:
    """Takes over the solves that a user has made with another timer."""

    def __init__(self, unit_of_work: SolvingUnitOfWork) -> None:
        self._unit_of_work = unit_of_work

    async def import_solves(
        self, user_id: UserId, session_id: UUID, imported: Sequence[ImportedSolve]
    ) -> int:
        """Add the solves that the user does not have yet and return their number.

        A file can so be imported again when the other timer has added solves to
        it, or when an import broke off.
        """
        async with self._unit_of_work.transaction() as work:
            # Locked, so that the same solves sent twice at once are added once.
            session = await work.sessions.get_for_update(user_id, session_id)
            if session is None:
                raise SolveSessionNotFoundError()

            now = datetime.now(UTC)
            solves = [
                Solve(
                    id=uuid4(),
                    user_id=user_id,
                    session_id=session.id,
                    duration_ms=item.duration_ms,
                    penalty=item.penalty,
                    scramble=item.scramble,
                    step_ends_ms=item.step_ends_ms,
                    note=item.note,
                    solved_at=item.solved_at,
                    created_at=now,
                    updated_at=now,
                )
                for item in imported
            ]
            # Counted, because two solves of a file can look the same.
            similar = await work.solves.list_like(user_id, session.puzzle, solves)
            known = Counter(map(_look, similar))
            added = []
            for solve in solves:
                if known[_look(solve)] > 0:
                    known[_look(solve)] -= 1
                else:
                    added.append(solve)
            await work.solves.add_all(added)
            return len(added)


def _look(solve: Solve) -> tuple[datetime, int, str | None]:
    """What tells a solve from others when its id is not known.

    Other timers keep the time of a solve only in seconds. The penalty and the
    note are left out, because they may have been changed on one side.
    """
    second = solve.solved_at.replace(microsecond=0)
    return second, solve.duration_ms, solve.scramble
