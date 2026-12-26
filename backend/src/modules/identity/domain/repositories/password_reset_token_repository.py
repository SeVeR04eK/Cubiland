from datetime import datetime
from typing import Protocol

from src.modules.identity.domain.entities.password_reset_token import (
    PasswordResetToken,
)
from src.shared.domain import UserId


class PasswordResetTokenRepository(Protocol):
    async def get_by_token_hash(self, token_hash: str) -> PasswordResetToken | None: ...

    async def add(self, token: PasswordResetToken) -> None: ...

    async def invalidate_active_for_user(
        self,
        user_id: UserId,
        *,
        at: datetime,
    ) -> None: ...

    async def consume(self, token: PasswordResetToken, *, at: datetime) -> bool: ...

    async def delete_expired(self, *, at: datetime) -> int:
        """Delete what is of no use to anyone after ``at``; return how many."""
        ...
