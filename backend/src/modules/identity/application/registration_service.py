from uuid import UUID

from src.modules.identity.application.account_emails import (
    EMAIL_VERIFICATION_LIFETIME,
    account_emails_in,
)
from src.modules.identity.application.account_profiles import AccountProfile
from src.modules.identity.application.contracts import (
    CompromisedPasswordChecker,
    EmailProvider,
    IdentityClock,
    PasswordHasher,
)
from src.modules.identity.application.email_delivery import EmailOutboxDispatcher
from src.modules.identity.application.email_outbox import EmailDeliveryMessage
from src.modules.identity.application.exceptions import UsernameUnavailableError
from src.modules.identity.application.link_tokens import (
    link_token_hash,
    new_link_token,
)
from src.modules.identity.application.passwords import (
    hash_password,
    validate_new_password,
)
from src.modules.identity.application.unit_of_work import IdentityUnitOfWork
from src.modules.identity.domain.entities.email_verification_token import (
    EmailVerificationToken,
)
from src.modules.identity.domain.entities.user import User
from src.modules.identity.domain.exceptions import (
    EmailAlreadyExistsError,
    InvalidEmailVerificationTokenError,
)
from src.modules.identity.domain.value_objects.email import Email
from src.modules.identity.domain.value_objects.role import Role
from src.shared.language import Language


class RegistrationService:
    """Creates accounts and verifies their email addresses."""

    def __init__(
        self,
        unit_of_work: IdentityUnitOfWork,
        password_hasher: PasswordHasher,
        clock: IdentityClock,
        email_provider: EmailProvider,
        compromised_password_checker: CompromisedPasswordChecker | None = None,
        frontend_url: str = "http://localhost:3000",
        language: Language = Language.ENGLISH,
    ) -> None:
        self._unit_of_work = unit_of_work
        self._password_hasher = password_hasher
        self._clock = clock.now
        self._emails = EmailOutboxDispatcher(unit_of_work, email_provider, clock)
        self._compromised_password_checker = compromised_password_checker
        self._texts = account_emails_in(language, frontend_url)

    async def register(
        self,
        email: str,
        password: str,
        username: str,
        display_name: str | None,
    ) -> tuple[User, AccountProfile]:
        account_email = Email(email)
        username_value = self._unit_of_work.profiles.normalize_username(username)
        await validate_new_password(self._compromised_password_checker, password)

        # Hash before opening the transaction so no connection or lock is held
        # during the slow Argon2 computation.
        password_hash = await hash_password(self._password_hasher, password)
        async with self._unit_of_work.transaction() as work:
            # Fast-path checks only: concurrent registrations can both pass them,
            # so the unique constraints are the real guard. They are mapped to
            # these same errors: email in SqlAlchemyIdentityUnitOfWork.transaction,
            # username by the profiles adapter inside create_profile.
            if await work.users.get_by_email(account_email) is not None:
                raise EmailAlreadyExistsError()
            if await work.profiles.is_username_taken(username_value):
                raise UsernameUnavailableError()

            user = User.create(account_email, password_hash)
            await work.users.add(user)
            # Sessions use autoflush=False: insert the user row before the
            # profile and role rows that reference it.
            await work.flush()
            # Written on the same session inside this transaction (see
            # AccountProfiles), so a later failure rolls the profile back too.
            profile = await work.profiles.create_profile(
                user.id,
                username_value,
                display_name,
            )
            await work.users.assign_role(user.id, Role.USER)
            message_id = await self._add_verification(work, user)

        # Deliver only after commit, so a rolled-back registration never sends
        # an email. If this fails the outbox row remains for the Celery worker.
        await self._emails.deliver(message_id)
        return user, profile

    async def resend_verification(self, email: str) -> UUID | None:
        account_email = Email(email)
        async with self._unit_of_work.transaction() as work:
            # The row lock serializes concurrent resends for one account.
            user = await work.users.get_by_email_for_update(account_email)
            # Silently do nothing: the endpoint always answers 204 so it cannot
            # be used to discover which emails have (unverified) accounts.
            if user is None or user.is_verified or not user.is_active:
                return None
            # A partial unique index allows one unused token per user, so the
            # previous token must be retired before the new one is inserted.
            await work.email_verification_tokens.invalidate_unused_for_user(
                user.id,
                at=self._clock(),
            )
            message_id = await self._add_verification(work, user)

        await self._emails.deliver(message_id)
        return message_id

    async def verify_email(self, raw_token: str) -> None:
        if not raw_token:
            raise InvalidEmailVerificationTokenError()
        token_hash = link_token_hash(raw_token)
        async with self._unit_of_work.transaction() as work:
            # The unlocked lookup only finds which user to lock. Locks are then
            # taken user row first, token second, the same order as
            # resend_verification, so the two flows cannot deadlock.
            token_user_id = (
                await work.email_verification_tokens.get_user_id_by_token_hash(
                    token_hash
                )
            )
            if token_user_id is None:
                raise InvalidEmailVerificationTokenError()
            user = await work.users.get_by_id_for_update(token_user_id)
            token = await work.email_verification_tokens.get_by_token_hash_for_update(
                token_hash
            )
            # Re-check after locking: the token may have changed in between.
            if token is None or token.user_id != token_user_id or user is None:
                raise InvalidEmailVerificationTokenError()
            now = self._clock()
            token.consume(at=now)
            user.verify_email(at=now)
            await work.users.update(user)
            await work.email_verification_tokens.update(token)

    async def _add_verification(self, work: IdentityUnitOfWork, user: User) -> UUID:
        """Store a new token and the email with its link, and return the email's id."""
        raw_token = new_link_token()
        await work.email_verification_tokens.add(
            EmailVerificationToken(
                link_token_hash(raw_token),
                user.id,
                self._clock() + EMAIL_VERIFICATION_LIFETIME,
            )
        )
        message = EmailDeliveryMessage.create(
            user.id,
            user.email,
            self._texts.verify_email(raw_token),
        )
        await work.email_outbox.add(message)
        return message.id
