from uuid import UUID

import structlog

from src.modules.identity.application.contracts import IdentityClock
from src.modules.identity.application.unit_of_work import IdentityUnitOfWork
from src.modules.identity.domain.entities.refresh_session import RefreshSession
from src.shared.domain import UserId

security_logger = structlog.get_logger("security")


class SessionService:
    """Where users are signed in, and signing out of one of these places."""

    def __init__(self, unit_of_work: IdentityUnitOfWork, clock: IdentityClock) -> None:
        self._unit_of_work = unit_of_work
        self._clock = clock.now

    async def list_sessions(self, user_id: UserId) -> list[RefreshSession]:
        async with self._unit_of_work.transaction() as work:
            return await work.sessions.list_open(user_id, at=self._clock())

    async def end_session(self, user_id: UserId, token_family_id: UUID) -> bool:
        """Sign out of one place. False when the user is not signed in there."""
        async with self._unit_of_work.transaction() as work:
            # Refreshing locks the account first as well, so it is over by now
            # or finds the session ended.
            await work.users.get_by_id_for_update(user_id)
            sessions = await work.sessions.list_open(user_id, at=self._clock())
            if all(session.token_family_id != token_family_id for session in sessions):
                return False
            await work.sessions.revoke_family(token_family_id)
        security_logger.info("security_event_session_ended_by_user")
        return True
