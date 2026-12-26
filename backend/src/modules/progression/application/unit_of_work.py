from contextlib import AbstractAsyncContextManager
from typing import Protocol

from src.modules.progression.domain import (
    AchievementAwardRepository,
    CompletedChallengeRepository,
    GoalRepository,
)


class ProgressionUnitOfWork(Protocol):
    """Progression repositories that share one database transaction.

    Writes run inside ``transaction()``, which commits when the block exits
    normally and rolls back when it raises.
    """

    awards: AchievementAwardRepository
    goals: GoalRepository
    challenges: CompletedChallengeRepository

    def transaction(self) -> AbstractAsyncContextManager[ProgressionUnitOfWork]: ...
