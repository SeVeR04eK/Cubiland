from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from sqlalchemy.ext.asyncio import AsyncSession

from src.modules.user_profiles.application.unit_of_work import UserProfilesUnitOfWork
from src.modules.user_profiles.domain.repositories import (
    UserProfileRepository,
    UserSettingsRepository,
)
from src.modules.user_profiles.infrastructure.repositories import (
    SqlAlchemyUserProfileRepository,
    SqlAlchemyUserSettingsRepository,
)


class SqlAlchemyUserProfilesUnitOfWork:
    """User Profiles repositories sharing one AsyncSession and its transaction.

    Unlike Identity's unit of work, ``transaction()`` does not call
    ``session.begin()``: it joins whatever transaction the session has open
    and commits or rolls that back. On HTTP requests the session is the
    request-scoped one that ``get_current_user`` has already read through,
    which autobegan a transaction, and ``begin()`` refuses to start a second.
    That transaction holds only those authentication reads, and sessions from
    ``get_session`` are never written to outside a unit of work, so the commit
    persists nothing but this block's writes.
    """

    profiles: UserProfileRepository
    settings: UserSettingsRepository

    def __init__(self, session: AsyncSession) -> None:
        self.profiles = SqlAlchemyUserProfileRepository(session)
        self.settings = SqlAlchemyUserSettingsRepository(session)
        self._session = session

    @asynccontextmanager
    async def transaction(self) -> AsyncIterator[UserProfilesUnitOfWork]:
        # Like session.begin(), roll back on every way out of the block: a
        # failed commit (so the session stays usable) and BaseExceptions such
        # as asyncio.CancelledError, which ``except Exception`` would miss.
        try:
            yield self
            await self._session.commit()
        except BaseException:
            await self._session.rollback()
            raise
