from datetime import datetime
from typing import Protocol
from uuid import UUID

from src.modules.identity.domain.entities.refresh_session import RefreshSession
from src.shared.domain import UserId


class RefreshSessionRepository(Protocol):
    async def get_by_id(self, session_id: UUID) -> RefreshSession | None: ...

    async def get_by_token_hash(
        self,
        token_hash: str,
    ) -> RefreshSession | None: ...

    async def get_by_token_hash_for_update(
        self,
        token_hash: str,
    ) -> RefreshSession | None: ...

    async def list_open(self, user_id: UserId, *, at: datetime) -> list[RefreshSession]:
        """The live end of every sign-in, the one used last first."""
        ...

    async def add(self, session: RefreshSession) -> None: ...

    async def revoke(
        self,
        session_id: UUID,
        *,
        replaced_by_session_id: UUID | None = None,
    ) -> bool: ...

    async def revoke_active_descendant(self, session_id: UUID) -> bool: ...

    async def revoke_family(self, token_family_id: UUID) -> None: ...

    async def revoke_user_sessions(self, user_id: UserId) -> int: ...

    async def delete_expired(self, *, at: datetime) -> int:
        """Delete what is of no use to anyone after ``at``; return how many."""
        ...
