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
    """User Profiles repositories sharing one AsyncSession and its transaction."""

    profiles: UserProfileRepository
    settings: UserSettingsRepository

    def __init__(self, session: AsyncSession) -> None:
        self.profiles = SqlAlchemyUserProfileRepository(session)
        self.settings = SqlAlchemyUserSettingsRepository(session)
        self._session = session

    @asynccontextmanager
    async def transaction(self) -> AsyncIterator[UserProfilesUnitOfWork]:
        async with self._session.begin():
            yield self
