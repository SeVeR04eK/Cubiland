from uuid import uuid4

import structlog

from src.modules.identity.application.account_emails import (
    PASSWORD_CHANGED_SUBJECT,
    render_password_changed_email,
)
from src.modules.identity.application.contracts import (
    AccountLoginThrottle,
    CompromisedPasswordChecker,
    IdentityClock,
    PasswordHasher,
)
from src.modules.identity.application.email_outbox import EmailDeliveryMessage
from src.modules.identity.application.passwords import (
    hash_password,
    validate_new_password,
    verify_password,
)
from src.modules.identity.application.unit_of_work import IdentityUnitOfWork
from src.modules.identity.domain.entities.user import User
from src.modules.identity.domain.exceptions import (
    InvalidCredentialsError,
    LoginRateLimitExceededError,
    UserNotFoundError,
)
from src.shared.domain import UserId

security_logger = structlog.get_logger("security")


class AccountService:
    """What signed-in users see and change of their own account.

    A change asks for the password again, because an open browser does not prove
    that the owner of the account sits in front of it.
    """

    def __init__(
        self,
        unit_of_work: IdentityUnitOfWork,
        password_hasher: PasswordHasher,
        clock: IdentityClock,
        compromised_password_checker: CompromisedPasswordChecker | None = None,
        account_login_throttle: AccountLoginThrottle | None = None,
        frontend_url: str = "http://localhost:3000",
    ) -> None:
        self._unit_of_work = unit_of_work
        self._password_hasher = password_hasher
        self._clock = clock.now
        self._compromised_password_checker = compromised_password_checker
        self._account_login_throttle = account_login_throttle
        self._frontend_url = frontend_url.rstrip("/")

    async def get_account(self, user_id: UserId) -> User:
        async with self._unit_of_work.transaction() as work:
            user = await work.users.get_by_id(user_id)
        if user is None:
            raise UserNotFoundError
        return user

    async def change_password(
        self,
        user_id: UserId,
        current_password: str,
        new_password: str,
        client_ip: str,
    ) -> None:
        confirmed = await self._confirm_password(user_id, current_password, client_ip)
        await validate_new_password(self._compromised_password_checker, new_password)
        # Before the transaction, so that no lock is held during the slow hash.
        password_hash = await hash_password(self._password_hasher, new_password)

        async with self._unit_of_work.transaction() as work:
            user = await work.users.get_by_id_for_update(user_id)
            # The password may have been changed since it was confirmed.
            if user is None or user.password_hash != confirmed.password_hash:
                raise InvalidCredentialsError()
            now = self._clock()
            user.change_password_hash(password_hash, at=now)
            await work.users.update(user)
            # Whoever knew the old password loses access, on every device.
            await work.sessions.revoke_user_sessions(user_id)
            # A link sent earlier must not replace the new password.
            await work.password_reset_tokens.invalidate_active_for_user(user_id, at=now)
            await work.email_outbox.add(
                EmailDeliveryMessage(
                    id=uuid4(),
                    user_id=user_id.value,
                    recipient=user.email.value,
                    subject=PASSWORD_CHANGED_SUBJECT,
                    body=render_password_changed_email(self._frontend_url, now),
                )
            )
        security_logger.info("security_event_password_changed")

    async def _confirm_password(
        self, user_id: UserId, password: str, client_ip: str
    ) -> User:
        """Return the account if this is its password.

        Wrong passwords count together with those of failed sign-ins, so that a
        stolen session gives nobody more guesses.
        """
        user = await self.get_account(user_id)
        throttle = self._account_login_throttle
        if throttle is not None and await throttle.is_limited(user.email, client_ip):
            raise LoginRateLimitExceededError()
        if not await verify_password(
            self._password_hasher, password, user.password_hash
        ):
            if throttle is not None:
                await throttle.record_failure(user.email, client_ip)
            raise InvalidCredentialsError()
        if throttle is not None:
            await throttle.clear(user.email, client_ip)
        return user
