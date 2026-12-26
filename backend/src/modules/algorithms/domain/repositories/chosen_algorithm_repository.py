from typing import Protocol

from src.modules.algorithms.domain.entities import ChosenAlgorithm
from src.shared.domain import UserId


class ChosenAlgorithmRepository(Protocol):
    """Reading is limited to one user, so no choice of another can leak."""

    async def list_of(self, user_id: UserId) -> list[ChosenAlgorithm]:
        """The choices for all cases that have one."""
        ...

    async def put(self, chosen: ChosenAlgorithm) -> None:
        """Store the choice in place of the one that the case has.

        Choosing the same moves again keeps the time of the first choice.
        """
        ...

    async def remove(self, user_id: UserId, case_id: str) -> None: ...
