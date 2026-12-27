from typing import Protocol

from src.modules.identity.domain.entities.google_account import GoogleAccount
from src.shared.domain import UserId


class GoogleAccountRepository(Protocol):
    async def get_by_subject(self, subject: str) -> GoogleAccount | None: ...

    async def get_by_user_id(self, user_id: UserId) -> GoogleAccount | None: ...

    async def add(self, account: GoogleAccount) -> None: ...

    async def delete(self, user_id: UserId) -> None: ...
