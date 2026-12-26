from contextlib import AbstractAsyncContextManager
from typing import Protocol

from src.modules.progression.domain import AchievementAwardRepository


class ProgressionUnitOfWork(Protocol):
    """Progression repositories that share one database transaction.

    Writes run inside ``transaction()``, which commits when the block exits
    normally and rolls back when it raises.
    """

    awards: AchievementAwardRepository

    def transaction(self) -> AbstractAsyncContextManager[ProgressionUnitOfWork]: ...
