from datetime import UTC, datetime

from src.modules.progression.application.unit_of_work import ProgressionUnitOfWork
from src.modules.progression.domain import Goal, GoalKind
from src.shared.domain import UserId


class GoalService:
    """Use cases for the goals of the authenticated user.

    Callers pass the ``UserId`` they authenticated. How close the user is to a
    goal follows from the statistics, which the clients have anyway. Only they
    know when a day of the user begins.
    """

    def __init__(self, unit_of_work: ProgressionUnitOfWork) -> None:
        self._unit_of_work = unit_of_work

    async def list_goals(self, user_id: UserId) -> list[Goal]:
        """The goals in the order of their kinds."""
        goals = await self._unit_of_work.goals.list_of(user_id)
        order = list(GoalKind)
        return sorted(goals, key=lambda goal: order.index(goal.kind))

    async def set_goal(self, user_id: UserId, kind: GoalKind, target: int) -> None:
        """Set a goal in place of the last one of its kind.

        Raises ``InvalidGoalError`` for a target that the kind cannot have.
        """
        goal = Goal(user_id=user_id, kind=kind, target=target, set_at=datetime.now(UTC))
        async with self._unit_of_work.transaction() as work:
            await work.goals.put(goal)

    async def remove_goal(self, user_id: UserId, kind: GoalKind) -> None:
        """Forget a goal. One that is not there stays so."""
        async with self._unit_of_work.transaction() as work:
            await work.goals.remove(user_id, kind)
