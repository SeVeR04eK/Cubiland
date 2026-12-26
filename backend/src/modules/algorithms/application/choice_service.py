from datetime import UTC, datetime

from src.modules.algorithms.application.unit_of_work import AlgorithmsUnitOfWork
from src.modules.algorithms.domain import ChosenAlgorithm
from src.shared.domain import UserId


class ChoiceService:
    """Use cases for the algorithms that the authenticated user chooses.

    Callers pass the ``UserId`` they authenticated. The service does not know
    which algorithms there are for a case, because they are content of the
    frontend.
    """

    def __init__(self, unit_of_work: AlgorithmsUnitOfWork) -> None:
        self._unit_of_work = unit_of_work

    async def list_choices(self, user_id: UserId) -> list[ChosenAlgorithm]:
        return await self._unit_of_work.choices.list_of(user_id)

    async def choose(self, user_id: UserId, case_id: str, moves: str) -> None:
        chosen = ChosenAlgorithm(
            user_id=user_id, case_id=case_id, moves=moves, chosen_at=datetime.now(UTC)
        )
        async with self._unit_of_work.transaction() as work:
            await work.choices.put(chosen)

    async def remove_choice(self, user_id: UserId, case_id: str) -> None:
        """Go back to the usual algorithm. A case without a choice stays as it is."""
        async with self._unit_of_work.transaction() as work:
            await work.choices.remove(user_id, case_id)
