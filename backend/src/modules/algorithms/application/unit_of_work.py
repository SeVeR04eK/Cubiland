from contextlib import AbstractAsyncContextManager
from typing import Protocol

from src.modules.algorithms.domain import (
    AlgorithmAttemptRepository,
    CaseMarkRepository,
    ChosenAlgorithmRepository,
)


class AlgorithmsUnitOfWork(Protocol):
    """Algorithms repositories that share one database transaction.

    Reads may use the repositories directly. Writes run inside
    ``transaction()``, which commits when the block exits normally and rolls
    back when it raises.
    """

    attempts: AlgorithmAttemptRepository
    marks: CaseMarkRepository
    choices: ChosenAlgorithmRepository

    def transaction(self) -> AbstractAsyncContextManager[AlgorithmsUnitOfWork]: ...
