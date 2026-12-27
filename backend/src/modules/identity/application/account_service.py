from dataclasses import dataclass

import structlog

from src.modules.identity.application.account_emails import (
    CONFIRM_EMAIL_SUBJECT,
    EMAIL_CHANGE_LIFETIME,
    EMAIL_CHANGED_SUBJECT,
    GOOGLE_CONNECTED_SUBJECT,
    GOOGLE_DISCONNECTED_SUBJECT,
    PASSWORD_CHANGED_SUBJECT,
    render_confirm_email,
    render_email_changed_email,
    render_google_connected_email,
    render_google_disconnected_email,
    render_password_changed_email,
)
from src.modules.identity.application.contracts import (
    AccountLoginThrottle,
    CompromisedPasswordChecker,
    IdentityClock,
    PasswordHasher,
    Subscriptions,
)
from src.modules.identity.application.email_outbox import EmailDeliveryMessage
from src.modules.identity.application.link_tokens import (
    link_token_hash,
    new_link_token,
)
from src.modules.identity.application.passwords import (
    hash_password,
    validate_new_password,
    verify_password,
)
from src.modules.identity.application.unit_of_work import IdentityUnitOfWork
from src.modules.identity.domain.entities.email_change import EmailChange
from src.modules.identity.domain.entities.google_account import GoogleAccount
from src.modules.identity.domain.entities.user import User
from src.modules.identity.domain.exceptions import (
    EmailAlreadyExistsError,
    GoogleAccountTakenError,
    InvalidCredentialsError,
    InvalidEmailChangeError,
    LastSignInMethodError,
    LoginRateLimitExceededError,
    UserNotFoundError,
)
from src.modules.identity.domain.value_objects.email import Email
from src.modules.identity.domain.value_objects.google_identity import GoogleIdentity
from src.shared.domain import UserId

security_logger = structlog.get_logger("security")


@dataclass(frozen=True, slots=True)
class Account:
    user: User
    # The new address that still has to be confirmed.
    pending_email: Email | None
    google: GoogleAccount | None


# What shows that the owner of the account asks for a change: the password, or the
# connected Google account, with which they have just signed in once more.
Proof = str | GoogleIdentity


class AccountService:
    """What signed-in users see and change of their own account.

    A change asks for the password again, because an open browser does not prove
    that the owner of the account sits in front of it. Users who have none show
    their Google account instead.
    """

    def __init__(
        self,
        unit_of_work: IdentityUnitOfWork,
        password_hasher: PasswordHasher,
        clock: IdentityClock,
        compromised_password_checker: CompromisedPasswordChecker | None = None,
        account_login_throttle: AccountLoginThrottle | None = None,
        subscriptions: Subscriptions | None = None,
        frontend_url: str = "http://localhost:3000",
    ) -> None:
        self._unit_of_work = unit_of_work
        self._password_hasher = password_hasher
        self._clock = clock.now
        self._compromised_password_checker = compromised_password_checker
        self._account_login_throttle = account_login_throttle
        self._subscriptions = subscriptions
        self._frontend_url = frontend_url.rstrip("/")

    async def get_account(self, user_id: UserId) -> Account:
        async with self._unit_of_work.transaction() as work:
            user = await work.users.get_by_id(user_id)
            change = await work.email_changes.get_by_user_id(user_id)
            google = await work.google_accounts.get_by_user_id(user_id)
        if user is None:
            raise UserNotFoundError
        is_pending = change is not None and change.is_open(at=self._clock())
        return Account(
            user, change.new_email if change and is_pending else None, google
        )

    async def change_password(
        self,
        user_id: UserId,
        current_password: str,
        new_password: str,
        client_ip: str,
    ) -> None:
        confirmed = await self._confirm(user_id, current_password, client_ip)
        await validate_new_password(self._compromised_password_checker, new_password)
        # Before the transaction, so that no lock is held during the slow hash.
        password_hash = await hash_password(self._password_hasher, new_password)

        async with self._unit_of_work.transaction() as work:
            user = await self._lock_unchanged(work, confirmed)
            now = self._clock()
            user.change_password_hash(password_hash, at=now)
            await work.users.update(user)
            # Whoever knew the old password loses access, on every device.
            await work.sessions.revoke_user_sessions(user_id)
            # A link sent earlier must not replace the new password.
            await work.password_reset_tokens.invalidate_active_for_user(user_id, at=now)
            # Nor may an address that someone else asked for with the old password.
            await work.email_changes.delete(user_id)
            await work.email_outbox.add(
                EmailDeliveryMessage.create(
                    user.id,
                    user.email,
                    PASSWORD_CHANGED_SUBJECT,
                    render_password_changed_email(self._frontend_url, now),
                )
            )
        security_logger.info("security_event_password_changed")

    async def request_email_change(
        self, user_id: UserId, new_email: str, proof: Proof, client_ip: str
    ) -> None:
        """Send a link to the new address. The old one stays until it is opened."""
        address = Email(new_email)
        confirmed = await self._confirm(user_id, proof, client_ip)
        async with self._unit_of_work.transaction() as work:
            # Locked, so that two requests cannot send two valid links.
            # A new password drops the open change, so none may follow with the old one.
            user = await self._lock_unchanged(work, confirmed)
            # The own address is taken as well. Registration says so, too.
            if await work.users.get_by_email(address) is not None:
                raise EmailAlreadyExistsError()
            now = self._clock()
            raw_token = new_link_token()
            await work.email_changes.save(
                EmailChange(
                    user_id,
                    address,
                    link_token_hash(raw_token),
                    created_at=now,
                    expires_at=now + EMAIL_CHANGE_LIFETIME,
                )
            )
            await work.email_outbox.add(
                EmailDeliveryMessage.create(
                    user.id,
                    address,
                    CONFIRM_EMAIL_SUBJECT,
                    render_confirm_email(self._frontend_url, raw_token),
                )
            )
        security_logger.info("security_event_email_change_requested")

    async def confirm_email_change(self, raw_token: str) -> None:
        """Use the new address from now on. Whoever has the token can read its mail."""
        token_hash = link_token_hash(raw_token)
        async with self._unit_of_work.transaction() as work:
            # The first lookup only finds which user to lock. The change is read
            # again after that, because it may be used or replaced by then.
            found = await work.email_changes.get_by_token_hash(token_hash)
            if found is None:
                raise InvalidEmailChangeError()
            user = await work.users.get_by_id_for_update(found.user_id)
            change = await work.email_changes.get_by_token_hash(token_hash)
            now = self._clock()
            if user is None or change is None or not change.is_open(at=now):
                raise InvalidEmailChangeError()
            if await work.users.get_by_email(change.new_email) is not None:
                raise EmailAlreadyExistsError()

            old_email = user.email
            user.change_email(change.new_email, at=now)
            await work.users.update(user)
            await work.email_changes.delete(user.id)
            # Links that were sent to the old address must not open the account.
            await work.password_reset_tokens.invalidate_active_for_user(user.id, at=now)
            await work.email_outbox.add(
                EmailDeliveryMessage.create(
                    user.id,
                    old_email,
                    EMAIL_CHANGED_SUBJECT,
                    render_email_changed_email(
                        self._frontend_url, user.email.value, now
                    ),
                )
            )
        security_logger.info("security_event_email_changed")

    async def connect_google(
        self, user_id: UserId, identity: GoogleIdentity, password: str, client_ip: str
    ) -> None:
        """Let a Google account open this one, too."""
        confirmed = await self._confirm(user_id, password, client_ip)
        async with self._unit_of_work.transaction() as work:
            user = await self._lock_unchanged(work, confirmed)
            if await work.google_accounts.get_by_user_id(user_id) is not None:
                raise GoogleAccountTakenError()
            if await work.google_accounts.get_by_subject(identity.subject) is not None:
                raise GoogleAccountTakenError()
            now = self._clock()
            await work.google_accounts.add(GoogleAccount(user_id, identity, now))
            await work.email_outbox.add(
                EmailDeliveryMessage.create(
                    user.id,
                    user.email,
                    GOOGLE_CONNECTED_SUBJECT,
                    render_google_connected_email(
                        self._frontend_url, identity.email.value, now
                    ),
                )
            )
        security_logger.info("security_event_google_connected")

    async def disconnect_google(
        self, user_id: UserId, password: str, client_ip: str
    ) -> None:
        if (await self.get_account(user_id)).user.password_hash is None:
            raise LastSignInMethodError()
        confirmed = await self._confirm(user_id, password, client_ip)
        async with self._unit_of_work.transaction() as work:
            user = await self._lock_unchanged(work, confirmed)
            google = await work.google_accounts.get_by_user_id(user_id)
            if google is None:
                return
            await work.google_accounts.delete(user_id)
            await work.email_outbox.add(
                EmailDeliveryMessage.create(
                    user.id,
                    user.email,
                    GOOGLE_DISCONNECTED_SUBJECT,
                    render_google_disconnected_email(
                        self._frontend_url, google.identity.email.value, self._clock()
                    ),
                )
            )
        security_logger.info("security_event_google_disconnected")

    async def delete_account(
        self, user_id: UserId, proof: Proof, client_ip: str
    ) -> None:
        """Delete the account with everything that belongs to it, for good.

        The rows of the other modules go with the account in the database.
        """
        confirmed = await self._confirm(user_id, proof, client_ip)
        if self._subscriptions is not None:
            # First, because nobody could end it once the account is gone.
            await self._subscriptions.end(user_id)
        async with self._unit_of_work.transaction() as work:
            await self._lock_unchanged(work, confirmed)
            await work.users.delete(user_id)
        security_logger.info("security_event_account_deleted")

    async def _lock_unchanged(self, work: IdentityUnitOfWork, confirmed: User) -> User:
        """The account, unless its password was changed since it was confirmed."""
        user = await work.users.get_by_id_for_update(confirmed.id)
        if user is None or user.password_hash != confirmed.password_hash:
            raise InvalidCredentialsError()
        return user

    async def _confirm(self, user_id: UserId, proof: Proof, client_ip: str) -> User:
        """Return the account if the proof is that of its owner.

        Wrong passwords count together with those of failed sign-ins, so that a
        stolen session gives nobody more guesses.
        """
        account = await self.get_account(user_id)
        user = account.user
        if isinstance(proof, GoogleIdentity):
            google = account.google
            if google is None or google.identity.subject != proof.subject:
                raise InvalidCredentialsError()
            return user

        throttle = self._account_login_throttle
        if throttle is not None and await throttle.is_limited(user.email, client_ip):
            raise LoginRateLimitExceededError()
        if user.password_hash is None or not await verify_password(
            self._password_hasher, proof, user.password_hash
        ):
            if throttle is not None:
                await throttle.record_failure(user.email, client_ip)
            raise InvalidCredentialsError()
        if throttle is not None:
            await throttle.clear(user.email, client_ip)
        return user
