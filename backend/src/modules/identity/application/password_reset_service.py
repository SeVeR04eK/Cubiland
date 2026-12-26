import structlog

from src.modules.identity.application.account_emails import (
    RESET_PASSWORD_SUBJECT,
    render_reset_password_email,
)
from src.modules.identity.application.contracts import (
    CompromisedPasswordChecker,
    IdentityClock,
    IdentityConfig,
    PasswordHasher,
)
from src.modules.identity.application.email_outbox import EmailDeliveryMessage
from src.modules.identity.application.exceptions import (
    PasswordResetOutboxPersistenceError,
)
from src.modules.identity.application.link_tokens import (
    link_token_hash,
    new_link_token,
)
from src.modules.identity.application.passwords import (
    hash_password,
    validate_new_password,
)
from src.modules.identity.application.unit_of_work import IdentityUnitOfWork
from src.modules.identity.domain.entities.password_reset_token import (
    PasswordResetToken,
)
from src.modules.identity.domain.exceptions import InvalidPasswordResetTokenError
from src.modules.identity.domain.value_objects.email import Email

security_logger = structlog.get_logger("security")


class PasswordResetService:
    """Sets a new password for users who forgot theirs, with a link by email."""

    def __init__(
        self,
        unit_of_work: IdentityUnitOfWork,
        password_hasher: PasswordHasher,
        config: IdentityConfig,
        clock: IdentityClock,
        compromised_password_checker: CompromisedPasswordChecker | None = None,
        frontend_url: str = "http://localhost:3000",
    ) -> None:
        self._unit_of_work = unit_of_work
        self._password_hasher = password_hasher
        self._config = config
        self._clock = clock.now
        self._compromised_password_checker = compromised_password_checker
        self._frontend_url = frontend_url.rstrip("/")

    async def request(self, email: str) -> None:
        account_email = Email(email)
        async with self._unit_of_work.transaction() as work:
            # Serializes reset issuance for this account, including concurrent requests.
            user = await work.users.get_by_email_for_update(account_email)
            # Sample clock after acquiring user lock to ensure timestamp reflects
            # post-lock state for one-active-token requirement
            now = self._clock()
            if user is None or not user.is_active:
                return

            await work.password_reset_tokens.invalidate_active_for_user(
                user.id,
                at=now,
            )
            raw_token = new_link_token()
            token = PasswordResetToken.create(
                link_token_hash(raw_token),
                user.id,
                now + self._config.password_reset_token_lifetime,
                created_at=now,
            )
            await work.password_reset_tokens.add(token)
            message = EmailDeliveryMessage.create(
                user.id,
                account_email,
                RESET_PASSWORD_SUBJECT,
                render_reset_password_email(
                    self._frontend_url,
                    raw_token,
                    self._config.password_reset_token_lifetime,
                ),
            )
            # Unlike registration, the reset email is not delivered inline: a
            # provider call only for existing accounts would make response
            # timing reveal whether the email is registered. The Celery Beat
            # outbox scan sends it instead.
            try:
                await work.email_outbox.add(message)
                await work.flush()
            except Exception as error:
                raise PasswordResetOutboxPersistenceError() from error

    async def reset(self, raw_token: str, new_password: str) -> bool:
        token_hash = link_token_hash(raw_token)
        now = self._clock()

        # Phase 1: cheap read-only check, so an invalid token never costs a
        # breach-API call or an Argon2 hash, and no lock is held while hashing.
        async with self._unit_of_work.transaction() as work:
            token = await work.password_reset_tokens.get_by_token_hash(token_hash)
            if token is None:
                return False
            try:
                token.validate_consumption(at=now)
            except InvalidPasswordResetTokenError:
                return False

        await validate_new_password(self._compromised_password_checker, new_password)
        password_hash = await hash_password(self._password_hasher, new_password)

        # Phase 2: re-validate, since the token may have been used or replaced
        # while the password was being hashed, then consume it under the lock.
        async with self._unit_of_work.transaction() as work:
            token = await work.password_reset_tokens.get_by_token_hash(token_hash)
            if token is None:
                return False
            try:
                token.validate_consumption(at=now)
            except InvalidPasswordResetTokenError:
                return False

            user = await work.users.get_by_id_for_update(token.user_id)
            if user is None or not user.is_active:
                return False

            # Sample clock after acquiring user lock to ensure timestamp reflects
            # post-lock state for expiry validation and password change
            now = self._clock()
            try:
                consumed = await work.password_reset_tokens.consume(token, at=now)
            except InvalidPasswordResetTokenError:
                return False
            # consume() is a conditional UPDATE; False means a concurrent reset
            # already used this token.
            if not consumed:
                return False

            user.change_password_hash(password_hash, at=now)
            await work.users.update(user)
            # Someone who knew the old password may have asked for another address.
            await work.email_changes.delete(user.id)
            # Log out every device: whoever knew the old password loses access.
            await work.sessions.revoke_user_sessions(user.id)

        security_logger.info("security_event_password_reset_completed")
        return True
