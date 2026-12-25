from contextlib import AbstractAsyncContextManager
from typing import Protocol

from src.modules.practice.domain import DrillResultRepository


class PracticeUnitOfWork(Protocol):
    """Practice repositories that share one database transaction.

    Reads may use the repositories directly. Writes run inside
    ``transaction()``, which commits when the block exits normally and rolls
    back when it raises.
    """

    results: DrillResultRepository

    def transaction(self) -> AbstractAsyncContextManager[PracticeUnitOfWork]: ...
