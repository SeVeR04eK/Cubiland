from collections.abc import Sequence
from typing import Protocol

from src.modules.shop.domain import Deed
from src.shared.domain import UserId


class Deeds(Protocol):
    """What users have done in the other modules that can bring coins."""

    async def list_for_user(self, user_id: UserId) -> Sequence[Deed]:
        """Return the deeds of a user. Its own transactions have ended by then."""
        ...
