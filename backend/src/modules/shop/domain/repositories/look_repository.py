from typing import Protocol

from src.modules.shop.domain.look import Look
from src.shared.domain import UserId


class LookRepository(Protocol):
    async def get(self, user_id: UserId) -> Look | None: ...

    async def get_or_add_for_update(self, look: Look) -> Look:
        """Return the stored look of the user, or store this one.

        It stays locked until the transaction ends, so that two purchases of the
        same user cannot spend the same coins.
        """
        ...

    async def update(self, look: Look) -> None: ...
