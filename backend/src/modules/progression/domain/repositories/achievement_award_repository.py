from collections.abc import Sequence
from dataclasses import dataclass
from datetime import datetime
from typing import Protocol

from src.modules.progression.domain.achievements import Achievement
from src.shared.domain import UserId


@dataclass(frozen=True, slots=True, kw_only=True)
class AchievementAward:
    """An achievement that a user has. It is never taken away again."""

    user_id: UserId
    achievement: Achievement
    # When the user did what it asks for, which can be long before it is stored.
    earned_at: datetime
    created_at: datetime


class AchievementAwardRepository(Protocol):
    async def list_for_user(self, user_id: UserId) -> list[AchievementAward]: ...

    async def add(self, awards: Sequence[AchievementAward]) -> None:
        """Store the awards. One that the user already has stays as it is."""
        ...
