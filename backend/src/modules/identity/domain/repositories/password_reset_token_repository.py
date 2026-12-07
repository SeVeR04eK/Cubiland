from datetime import datetime
from typing import Protocol

from src.modules.identity.domain.entities.password_reset_token import (
    PasswordResetToken,
)


class PasswordResetTokenRepository(Protocol):
    async def get_by_token_hash(self, token_hash: str) -> PasswordResetToken | None: ...

    async def add(self, token: PasswordResetToken) -> None: ...

    async def consume(self, token: PasswordResetToken, *, at: datetime) -> bool: ...
