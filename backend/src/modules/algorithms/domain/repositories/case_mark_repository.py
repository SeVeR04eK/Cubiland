from typing import Protocol

from src.modules.algorithms.domain.entities import CaseMark
from src.shared.domain import UserId


class CaseMarkRepository(Protocol):
    """Reading is limited to one user, so no mark of another can leak."""

    async def list_of(self, user_id: UserId) -> list[CaseMark]:
        """The marks of all cases that have one."""
        ...

    async def put(self, mark: CaseMark) -> None:
        """Store the mark in place of the one that the case has.

        Setting the same mark again keeps the time at which it was set first.
        """
        ...

    async def remove(self, user_id: UserId, case_id: str) -> None: ...
