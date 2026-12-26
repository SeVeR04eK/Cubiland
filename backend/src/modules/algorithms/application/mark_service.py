from datetime import UTC, datetime

from src.modules.algorithms.application.unit_of_work import AlgorithmsUnitOfWork
from src.modules.algorithms.domain import CaseMark, Mark
from src.shared.domain import UserId


class MarkService:
    """Use cases for the marks that the authenticated user gives to cases.

    Callers pass the ``UserId`` they authenticated. Only the user changes a mark:
    a fast attempt does not show that somebody recognises the case.
    """

    def __init__(self, unit_of_work: AlgorithmsUnitOfWork) -> None:
        self._unit_of_work = unit_of_work

    async def list_marks(self, user_id: UserId) -> list[CaseMark]:
        return await self._unit_of_work.marks.list_of(user_id)

    async def set_mark(self, user_id: UserId, case_id: str, mark: Mark) -> None:
        set_now = CaseMark(
            user_id=user_id, case_id=case_id, mark=mark, marked_at=datetime.now(UTC)
        )
        async with self._unit_of_work.transaction() as work:
            await work.marks.put(set_now)

    async def remove_mark(self, user_id: UserId, case_id: str) -> None:
        """Take the mark away. A case without one stays as it is."""
        async with self._unit_of_work.transaction() as work:
            await work.marks.remove(user_id, case_id)
