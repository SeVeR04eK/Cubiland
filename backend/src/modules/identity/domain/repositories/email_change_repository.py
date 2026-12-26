from datetime import datetime
from typing import Protocol

from src.modules.identity.domain.entities.email_change import EmailChange
from src.shared.domain import UserId


class EmailChangeRepository(Protocol):
    async def get_by_user_id(self, user_id: UserId) -> EmailChange | None: ...

    async def get_by_token_hash(self, token_hash: str) -> EmailChange | None: ...

    async def save(self, change: EmailChange) -> None:
        """Keep the change in place of an earlier one of the same user."""
        ...

    async def delete(self, user_id: UserId) -> None: ...

    async def delete_expired(self, *, at: datetime) -> int:
        """Delete what is of no use to anyone after ``at``; return how many."""
        ...
