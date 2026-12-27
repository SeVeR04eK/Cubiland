from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from src.infrastructure.database.integrity import violated_constraint_name
from src.modules.identity.application.account_profiles import AccountProfiles
from src.modules.identity.application.email_outbox import EmailOutboxRepository
from src.modules.identity.application.unit_of_work import IdentityUnitOfWork
from src.modules.identity.domain.exceptions import (
    EmailAlreadyExistsError,
    GoogleAccountTakenError,
)
from src.modules.identity.domain.repositories.email_change_repository import (
    EmailChangeRepository,
)
from src.modules.identity.domain.repositories.email_verification_token_repository import (
    EmailVerificationTokenRepository,
)
from src.modules.identity.domain.repositories.google_account_repository import (
    GoogleAccountRepository,
)
from src.modules.identity.domain.repositories.password_reset_token_repository import (
    PasswordResetTokenRepository,
)
from src.modules.identity.domain.repositories.refresh_session_repository import (
    RefreshSessionRepository,
)
from src.modules.identity.domain.repositories.user_repository import UserRepository
from src.modules.identity.infrastructure.email_outbox_repository import (
    SqlAlchemyEmailOutboxRepository,
)
from src.modules.identity.infrastructure.repositories import (
    SqlAlchemyEmailChangeRepository,
    SqlAlchemyEmailVerificationTokenRepository,
    SqlAlchemyGoogleAccountRepository,
    SqlAlchemyPasswordResetTokenRepository,
    SqlAlchemyRefreshSessionRepository,
    SqlAlchemyUserRepository,
)


class SqlAlchemyIdentityUnitOfWork:
    """Identity repositories sharing one AsyncSession and its transaction.

    ``profiles`` is supplied by the composition root and must be bound to the
    same ``session``; otherwise profile writes would commit independently and
    registration would stop being atomic.
    """

    users: UserRepository
    profiles: AccountProfiles
    sessions: RefreshSessionRepository
    email_verification_tokens: EmailVerificationTokenRepository
    password_reset_tokens: PasswordResetTokenRepository
    email_changes: EmailChangeRepository
    google_accounts: GoogleAccountRepository
    email_outbox: EmailOutboxRepository

    def __init__(
        self,
        session: AsyncSession,
        profiles: AccountProfiles,
    ) -> None:
        self.users = SqlAlchemyUserRepository(session)
        self.profiles = profiles
        self.sessions = SqlAlchemyRefreshSessionRepository(session)
        self.email_verification_tokens = SqlAlchemyEmailVerificationTokenRepository(
            session
        )
        self.password_reset_tokens = SqlAlchemyPasswordResetTokenRepository(session)
        self.email_changes = SqlAlchemyEmailChangeRepository(session)
        self.google_accounts = SqlAlchemyGoogleAccountRepository(session)
        self.email_outbox = SqlAlchemyEmailOutboxRepository(session)
        self._session = session

    async def flush(self) -> None:
        await self._session.flush()

    @asynccontextmanager
    async def transaction(self) -> AsyncIterator[IdentityUnitOfWork]:
        try:
            async with self._session.begin():
                yield self
        except IntegrityError as error:
            # Only Identity's own constraints are mapped here. Profile
            # constraints are translated by the profiles adapter at the point of
            # the write, so this module never needs to know their names.
            match violated_constraint_name(error):
                case "uq_identity_users_email":
                    raise EmailAlreadyExistsError() from error
                case (
                    "uq_identity_google_accounts_subject"
                    | "pk_identity_google_accounts"
                ):
                    raise GoogleAccountTakenError() from error
            raise
