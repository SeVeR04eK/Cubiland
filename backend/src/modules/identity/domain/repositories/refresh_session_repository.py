from typing import Protocol
from uuid import UUID

from src.modules.identity.domain.entities.refresh_session import RefreshSession
from src.modules.identity.domain.value_objects.user_id import UserId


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
