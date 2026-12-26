from collections.abc import Sequence
from typing import Protocol

from src.modules.progression.domain.challenges import CompletedChallenge
from src.shared.domain import UserId


class CompletedChallengeRepository(Protocol):
    async def list_of(self, user_id: UserId) -> list[CompletedChallenge]: ...

    async def add(self, completed: Sequence[CompletedChallenge]) -> None:
        """Store them. What the user has already completed stays as it is."""
        ...
