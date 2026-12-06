from datetime import datetime
from typing import Protocol

from src.modules.identity.domain.entities.email_verification_token import (
    EmailVerificationToken,
)
from src.modules.identity.domain.value_objects.user_id import UserId


class EmailVerificationTokenRepository(Protocol):
    async def get_user_id_by_token_hash(self, token_hash: str) -> UserId | None: ...

    async def get_by_token_hash_for_update(
        self,
        token_hash: str,
    ) -> EmailVerificationToken | None: ...

    async def invalidate_unused_for_user(
        self,
        user_id: UserId,
        *,
        at: datetime,
    ) -> None: ...

    async def add(self, token: EmailVerificationToken) -> None: ...

    async def update(self, token: EmailVerificationToken) -> None: ...
