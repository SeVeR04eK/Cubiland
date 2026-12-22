from contextlib import AbstractAsyncContextManager
from typing import Protocol

from src.modules.solving.domain import SolveRepository, SolveSessionRepository


class SolvingUnitOfWork(Protocol):
    """Solving repositories that share one database transaction.

    Reads may use the repositories directly. Writes run inside
    ``transaction()``, which commits when the block exits normally and rolls
    back when it raises.
    """

    solves: SolveRepository
    sessions: SolveSessionRepository

    def transaction(self) -> AbstractAsyncContextManager[SolvingUnitOfWork]: ...
