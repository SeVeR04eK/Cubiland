from types import TracebackType
from typing import Protocol

from src.modules.identity.application.account_profiles import AccountProfiles
from src.modules.identity.application.email_outbox import EmailOutboxRepository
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


class IdentityUnitOfWork(Protocol):
    users: UserRepository
    profiles: AccountProfiles
    sessions: RefreshSessionRepository
    email_verification_tokens: EmailVerificationTokenRepository
    password_reset_tokens: PasswordResetTokenRepository
    email_changes: EmailChangeRepository
    google_accounts: GoogleAccountRepository
    email_outbox: EmailOutboxRepository

    async def flush(self) -> None: ...

    def transaction(self) -> "IdentityUnitOfWorkTransaction": ...


class IdentityUnitOfWorkTransaction(Protocol):
    async def __aenter__(self) -> IdentityUnitOfWork: ...

    async def __aexit__(
        self,
        exc_type: type[BaseException] | None,
        exc_value: BaseException | None,
        traceback: TracebackType | None,
    ) -> bool | None: ...
