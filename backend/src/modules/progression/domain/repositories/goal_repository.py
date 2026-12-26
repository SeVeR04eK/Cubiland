from typing import Protocol

from src.modules.progression.domain.goals import Goal, GoalKind
from src.shared.domain import UserId


class GoalRepository(Protocol):
    """Reading is limited to one user, so no goal of another can leak."""

    async def list_of(self, user_id: UserId) -> list[Goal]: ...

    async def put(self, goal: Goal) -> None:
        """Store the goal in place of the one of the same kind.

        Setting the same target again keeps the time at which it was set.
        """
        ...

    async def remove(self, user_id: UserId, kind: GoalKind) -> None: ...
