from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from src.modules.identity.domain.exceptions import EmailAlreadyExistsError
from src.modules.identity.domain.repositories.refresh_session_repository import (
    RefreshSessionRepository,
)
from src.modules.identity.domain.repositories.user_repository import UserRepository
from src.modules.identity.infrastructure.repositories import (
    SqlAlchemyRefreshSessionRepository,
    SqlAlchemyUserRepository,
)
from src.modules.user_profiles.domain import (
    UsernameAlreadyExistsError,
    UserProfileRepository,
)


class SqlAlchemyIdentityUnitOfWork:
    users: UserRepository
    profiles: UserProfileRepository
    sessions: RefreshSessionRepository

    def __init__(
        self,
        session: AsyncSession,
        profiles: UserProfileRepository,
    ) -> None:
        self.users = SqlAlchemyUserRepository(session)
        self.profiles = profiles
        self.sessions = SqlAlchemyRefreshSessionRepository(session)
        self._session = session

    @asynccontextmanager
    async def transaction(self) -> AsyncIterator[SqlAlchemyIdentityUnitOfWork]:
        try:
            async with self._session.begin():
                yield self
        except IntegrityError as error:
            constraint = getattr(
                getattr(error.orig, "diag", None),
                "constraint_name",
                None,
            )
            if constraint == "uq_identity_users_email":
                raise EmailAlreadyExistsError() from error
            if constraint == "uq_user_profile_profiles_username":
                raise UsernameAlreadyExistsError() from error
            raise
