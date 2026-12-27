from datetime import datetime
from typing import Protocol

from src.shared.domain import UserId


class FriendRepository(Protocol):
    """Whom each user has added as a friend, and their invitation links."""

    async def add(self, user_id: UserId, friend_id: UserId, at: datetime) -> None:
        """Adding someone again changes nothing."""
        ...

    async def remove(self, user_id: UserId, friend_id: UserId) -> None:
        """End it from both sides."""
        ...

    async def has_added(self, user_id: UserId, friend_id: UserId) -> bool: ...

    async def list_added(self, user_id: UserId) -> list[UserId]:
        """Whom the user has added, the earliest first."""
        ...

    async def list_added_by(self, user_id: UserId) -> list[UserId]:
        """Who has added the user, the earliest first."""
        ...

    async def get_or_add_link(self, user_id: UserId, code: str) -> str:
        """The code of the user's link, which is this one if there was none."""
        ...

    async def replace_link(self, user_id: UserId, code: str) -> None: ...

    async def find_by_link(self, code: str) -> UserId | None: ...
