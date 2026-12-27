from collections.abc import Collection, Sequence
from typing import Protocol

from src.modules.community.domain.entities import Board, Place, Standing
from src.shared.domain import UserId


class StandingRepository(Protocol):
    """The best results. Only users whose profile is visible have a place."""

    async def list_competitors(self) -> list[UserId]:
        """Every user whose profile is visible, or who has added a friend."""
        ...

    async def replace(self, user_id: UserId, standings: Sequence[Standing]) -> None:
        """Store these as the only standings of the user."""
        ...

    async def delete_of_others(self) -> None:
        """Delete the standings of users who are no longer competitors."""
        ...

    async def list_of(self, user_ids: Collection[UserId]) -> list[Standing]:
        """On all boards, also of users without a place."""
        ...

    async def list_top(self, board: Board, limit: int) -> list[Place]: ...

    async def get_place(self, user_id: UserId, board: Board) -> Place | None: ...
