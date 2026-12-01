from typing import Protocol

from src.modules.identity.domain.entities.email_verification_token import (
    EmailVerificationToken,
)


class EmailVerificationTokenRepository(Protocol):
    async def get_by_token_hash_for_update(
        self,
        token_hash: str,
    ) -> EmailVerificationToken | None: ...

    async def add(self, token: EmailVerificationToken) -> None: ...

    async def update(self, token: EmailVerificationToken) -> None: ...
