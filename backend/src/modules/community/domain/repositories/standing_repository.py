from collections.abc import Sequence
from typing import Protocol

from src.modules.community.domain.entities import Board, Place, Standing
from src.shared.domain import UserId


class StandingRepository(Protocol):
    """The boards. Only users whose profile is visible have a place on them."""

    async def list_competitors(self) -> list[UserId]:
        """Every user whose profile is visible."""
        ...

    async def replace(self, user_id: UserId, standings: Sequence[Standing]) -> None:
        """Store these as the only standings of the user."""
        ...

    async def delete_of_others(self) -> None:
        """Delete the standings of users whose profile is no longer visible."""
        ...

    async def list_top(self, board: Board, limit: int) -> list[Place]: ...

    async def get_place(self, user_id: UserId, board: Board) -> Place | None: ...
