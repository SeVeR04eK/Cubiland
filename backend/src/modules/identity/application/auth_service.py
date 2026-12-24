import asyncio
import hashlib
import secrets
from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta
from urllib.parse import urlencode
from uuid import UUID, uuid4

import structlog

from src.modules.identity.application.account_profiles import AccountProfile
from src.modules.identity.application.contracts import (
    AccessTokenService,
    AccountLoginThrottle,
    CompromisedPasswordChecker,
    EmailProvider,
    IdentityClock,
    IdentityConfig,
    LoginIdentifier,
    PasswordHasher,
    RefreshTokenService,
)
from src.modules.identity.application.email_delivery import EmailOutboxDispatcher
from src.modules.identity.application.email_outbox import (
    EmailDeliveryMessage,
)
from src.modules.identity.application.email_verification_email import (
    EMAIL_VERIFICATION_SUBJECT,
    build_email_verification_url,
    render_email_verification_email,
)
from src.modules.identity.application.exceptions import (
    PasswordResetOutboxPersistenceError,
    UsernameUnavailableError,
)
from src.modules.identity.application.password_policy import validate_password
from src.modules.identity.application.password_reset_email import (
    render_password_reset_email,
)
from src.modules.identity.application.unit_of_work import IdentityUnitOfWork
from src.modules.identity.domain.entities.email_verification_token import (
    EmailVerificationToken,
)
from src.modules.identity.domain.entities.password_reset_token import (
    PasswordResetToken,
)
from src.modules.identity.domain.entities.refresh_session import RefreshSession
from src.modules.identity.domain.entities.user import User
from src.modules.identity.domain.exceptions import (
    AccountThrottleUnavailableError,
    CompromisedPasswordCheckUnavailableError,
    EmailAlreadyExistsError,
    InactiveUserError,
    InvalidCredentialsError,
    InvalidEmailVerificationTokenError,
    InvalidPasswordError,
    InvalidPasswordResetTokenError,
    InvalidRefreshSessionError,
    LoginRateLimitExceededError,
    UnverifiedUserError,
    UserNotFoundError,
)
from src.modules.identity.domain.value_objects.email import Email
from src.modules.identity.domain.value_objects.role import Role
from src.shared.domain import UserId

security_logger = structlog.get_logger("security")
# Argon2 hashing is CPU- and memory-heavy and would block the event loop, so it
# runs in threads. The small pool bounds how many hashes (each allocating
# ARGON2_MEMORY_COST KiB) run at once, which caps memory under a login flood.
_PASSWORD_WORKERS = ThreadPoolExecutor(
    max_workers=2,
    thread_name_prefix="identity-password",
)


class AuthenticationResult:
    __slots__ = ("access_token", "access_token_expires_in", "refresh_token")

    def __init__(
        self,
        access_token: str,
        refresh_token: str,
        access_token_expires_in: int,
    ) -> None:
        self.access_token = access_token
        self.refresh_token = refresh_token
        self.access_token_expires_in = access_token_expires_in


class IdentityAuthService:
    """Account, credential and session use cases for the identity module.

    Depends only on the Protocols in ``contracts`` and ``unit_of_work``; concrete
    adapters are wired in ``presentation.dependencies.get_auth_service``.
    """

    def __init__(
        self,
        unit_of_work: IdentityUnitOfWork,
        password_hasher: PasswordHasher,
        token_service: AccessTokenService,
        refresh_token_service: RefreshTokenService,
        config: IdentityConfig,
        clock: IdentityClock,
        compromised_password_checker: CompromisedPasswordChecker | None = None,
        account_login_throttle: AccountLoginThrottle | None = None,
        email_provider: EmailProvider | None = None,
        api_base_url: str = "http://localhost:8000",
        frontend_url: str = "http://localhost:3000",
    ) -> None:
        self._unit_of_work = unit_of_work
        self._password_hasher = password_hasher
        self._token_service = token_service
        self._refresh_token_service = refresh_token_service
        self._config = config
        self._clock = clock.now
        self._compromised_password_checker = compromised_password_checker
        self._account_login_throttle = account_login_throttle
        self._email_provider = email_provider
        self._api_base_url = api_base_url.rstrip("/")
        self._frontend_url = frontend_url.rstrip("/")
        self._email_dispatcher = (
            EmailOutboxDispatcher(unit_of_work, email_provider, clock)
            if email_provider is not None
            else None
        )

    async def _validate_new_password(self, password: str) -> None:
        validate_password(password)
        if self._compromised_password_checker is None:
            return
        try:
            compromised = await self._compromised_password_checker.is_compromised(
                password
            )
        except CompromisedPasswordCheckUnavailableError as error:
            raise CompromisedPasswordCheckUnavailableError(
                "Password security check is temporarily unavailable."
            ) from error
        if compromised:
            raise InvalidPasswordError(
                "Password has appeared in a known password breach."
            )

    async def register(
        self,
        email: str,
        password: str,
        username: str,
        display_name: str | None,
    ) -> tuple[User, AccountProfile]:
        if self._email_provider is None:
            raise RuntimeError("Email provider is required for user registration.")
        if self._email_dispatcher is None:
            raise RuntimeError("Email dispatcher is required for user registration.")
        account_email = Email(email)
        username_value = self._unit_of_work.profiles.normalize_username(username)
        await self._validate_new_password(password)

        # Hash before opening the transaction so no connection or lock is held
        # during the slow Argon2 computation.
        password_hash = await asyncio.get_running_loop().run_in_executor(
            _PASSWORD_WORKERS,
            self._password_hasher.hash,
            password,
        )
        delivery: EmailDeliveryMessage | None = None
        async with self._unit_of_work.transaction() as work:
            # Fast-path checks only: concurrent registrations can both pass them,
            # so the unique constraints are the real guard. They are mapped to
            # these same errors: email in SqlAlchemyIdentityUnitOfWork.transaction,
            # username by the profiles adapter inside create_profile.
            if await work.users.get_by_email(account_email) is not None:
                raise EmailAlreadyExistsError()
            if await work.profiles.is_username_taken(username_value):
                raise UsernameUnavailableError()

            user = User.create(
                account_email,
                password_hash,
            )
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

            raw_token = secrets.token_urlsafe(32)
            verification_token = EmailVerificationToken(
                hashlib.sha256(raw_token.encode("utf-8")).hexdigest(),
                user.id,
                self._clock() + timedelta(hours=24),
            )
            await work.email_verification_tokens.add(verification_token)
            delivery = self._build_verification_delivery(
                user.id.value,
                account_email.value,
                raw_token,
            )
            await work.email_outbox.add(delivery)

        # Deliver only after commit, so a rolled-back registration never sends
        # an email. If this fails the outbox row remains for the Celery worker.
        assert delivery is not None
        await self.deliver_verification_email(delivery.id)
        return user, profile

    def _build_verification_delivery(
        self,
        user_id: UUID,
        recipient: str,
        raw_token: str,
    ) -> EmailDeliveryMessage:
        verification_url = build_email_verification_url(
            self._frontend_url,
            raw_token,
        )
        return EmailDeliveryMessage(
            id=uuid4(),
            user_id=user_id,
            recipient=recipient,
            subject=EMAIL_VERIFICATION_SUBJECT,
            body=render_email_verification_email(verification_url),
        )

    async def resend_verification(self, email: str) -> UUID | None:
        if self._email_dispatcher is None:
            raise RuntimeError("Email dispatcher is required for verification email.")
        account_email = Email(email)
        delivery: EmailDeliveryMessage | None = None
        async with self._unit_of_work.transaction() as work:
            # The row lock serializes concurrent resends for one account.
            user = await work.users.get_by_email_for_update(account_email)
            # Silently do nothing: the endpoint always answers 204 so it cannot
            # be used to discover which emails have (unverified) accounts.
            if user is None or user.is_verified or not user.is_active:
                return None

            now = self._clock()
            # A partial unique index allows one unused token per user, so the
            # previous token must be retired before the new one is inserted.
            await work.email_verification_tokens.invalidate_unused_for_user(
                user.id,
                at=now,
            )
            raw_token = secrets.token_urlsafe(32)
            verification_token = EmailVerificationToken(
                hashlib.sha256(raw_token.encode("utf-8")).hexdigest(),
                user.id,
                now + timedelta(hours=24),
            )
            await work.email_verification_tokens.add(verification_token)
            delivery = self._build_verification_delivery(
                user.id.value,
                account_email.value,
                raw_token,
            )
            await work.email_outbox.add(delivery)

        assert delivery is not None
        await self.deliver_verification_email(delivery.id)
        return delivery.id

    async def deliver_verification_email(self, message_id: UUID) -> None:
        if self._email_dispatcher is None:
            raise RuntimeError("Email dispatcher is required for verification email.")
        await self._email_dispatcher.deliver(message_id)

    async def request_password_reset(self, email: str) -> None:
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
            raw_token = secrets.token_urlsafe(32)
            token = PasswordResetToken.create(
                hashlib.sha256(raw_token.encode("utf-8")).hexdigest(),
                user.id,
                now + self._config.password_reset_token_lifetime,
                created_at=now,
            )
            await work.password_reset_tokens.add(token)
            reset_url = (
                f"{self._frontend_url}/reset-password?{urlencode({'token': raw_token})}"
            )
            email_body = render_password_reset_email(
                reset_url,
                self._config.password_reset_token_lifetime,
            )
            delivery = EmailDeliveryMessage(
                id=uuid4(),
                user_id=user.id.value,
                recipient=account_email.value,
                subject="Reset your Cubiland password",
                body=email_body,
            )
            # Unlike registration, the reset email is not delivered inline: a
            # provider call only for existing accounts would make response
            # timing reveal whether the email is registered. The Celery Beat
            # outbox scan sends it instead.
            try:
                await work.email_outbox.add(delivery)
                await work.flush()
            except Exception as error:
                raise PasswordResetOutboxPersistenceError() from error

    async def reset_password(self, raw_token: str, new_password: str) -> bool:
        token_hash = hashlib.sha256(raw_token.encode("utf-8")).hexdigest()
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

        await self._validate_new_password(new_password)
        password_hash = await asyncio.get_running_loop().run_in_executor(
            _PASSWORD_WORKERS,
            self._password_hasher.hash,
            new_password,
        )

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
            # Log out every device: whoever knew the old password loses access.
            await work.sessions.revoke_user_sessions(user.id)

        security_logger.info("security_event_password_reset_completed")
        return True

    async def verify_email(self, raw_token: str) -> None:
        if not raw_token:
            raise InvalidEmailVerificationTokenError()
        token_hash = hashlib.sha256(raw_token.encode("utf-8")).hexdigest()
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

    async def login(
        self, identifier: str, password: str, client_ip: str
    ) -> AuthenticationResult:
        if "@" in identifier:
            login_identifier: LoginIdentifier = Email(identifier)
        else:
            login_identifier = self._unit_of_work.profiles.normalize_username(
                identifier
            )

        created_session_id: UUID | None = None
        try:
            async with self._unit_of_work.transaction() as work:
                if isinstance(login_identifier, Email):
                    user = await work.users.get_by_email_for_update(login_identifier)
                else:
                    # Usernames belong to the profiles module: resolve the name
                    # to an account id there, then lock the account row here.
                    # The profile row is not locked, so a concurrent rename can
                    # at most make this login act on the account the name named
                    # when it was read. Password, state and rehash checks below
                    # all run on the locked row.
                    user_id = await work.profiles.find_user_id_by_username(
                        login_identifier
                    )
                    user = (
                        await work.users.get_by_id_for_update(user_id)
                        if user_id is not None
                        else None
                    )
                # Key the throttle on the account's email when it exists, so
                # attempts by email and by username share one counter.
                throttle_identity: LoginIdentifier = (
                    user.email if user is not None else login_identifier
                )
                if self._account_login_throttle is not None:
                    try:
                        if await self._account_login_throttle.is_limited(
                            throttle_identity, client_ip
                        ):
                            raise LoginRateLimitExceededError()
                    except AccountThrottleUnavailableError:
                        raise AccountThrottleUnavailableError(
                            "Login throttling is temporarily unavailable."
                        ) from None

                # Failures for unknown accounts are counted too, so throttling
                # behaves the same whether or not the account exists.
                if user is None:
                    if self._account_login_throttle is not None:
                        await self._account_login_throttle.record_failure(
                            throttle_identity, client_ip
                        )
                    raise InvalidCredentialsError()
                password_is_valid = await asyncio.get_running_loop().run_in_executor(
                    _PASSWORD_WORKERS,
                    self._password_hasher.verify,
                    password,
                    user.password_hash,
                )
                if not password_is_valid:
                    if self._account_login_throttle is not None:
                        await self._account_login_throttle.record_failure(
                            throttle_identity, client_ip
                        )
                    raise InvalidCredentialsError()
                # Account state is checked only after the password, so it is
                # never revealed to someone without the right credentials.
                if not user.is_active:
                    raise InactiveUserError()
                if not user.is_verified:
                    raise UnverifiedUserError()

                # Upgrade hashes made with older Argon2 parameters while the
                # plaintext password is available.
                if self._password_hasher.needs_rehash(user.password_hash):
                    replacement_hash = await asyncio.get_running_loop().run_in_executor(
                        _PASSWORD_WORKERS,
                        self._password_hasher.hash,
                        password,
                    )
                    changed = user.change_password_hash(replacement_hash)
                    if changed:
                        await work.users.update(user)

                roles = await work.users.get_roles(user.id)
                if not roles:
                    raise InvalidCredentialsError()

                refresh_token = self._refresh_token_service.generate()
                session_id = uuid4()
                created_session_id = session_id
                session_record = RefreshSession.create(
                    user.id,
                    self._refresh_token_service.hash(refresh_token),
                    uuid4(),
                    self._clock() + self._config.refresh_token_lifetime,
                    session_id=session_id,
                )
                await work.sessions.add(session_record)

                access_token = self._token_service.create_access_token(
                    user.id,
                    str(session_id),
                )

            # The failure counter is reset only after the session has committed.
            if self._account_login_throttle is not None:
                try:
                    await self._account_login_throttle.clear(
                        throttle_identity, client_ip
                    )
                except AccountThrottleUnavailableError:
                    # Compensating revocation: if cleanup fails, revoke the newly created session
                    # to prevent an orphan authenticated session.
                    if created_session_id is not None:
                        async with self._unit_of_work.transaction() as work:
                            await work.sessions.revoke(
                                created_session_id,
                            )
                    raise

        except AccountThrottleUnavailableError:
            raise

        return AuthenticationResult(
            access_token,
            refresh_token,
            int(self._config.access_token_lifetime.total_seconds()),
        )

    async def refresh(self, refresh_token: str) -> AuthenticationResult:
        """Rotate a refresh token, detecting reuse of an already-rotated one.

        Failures are recorded in flags and raised only after the transaction
        commits: raising inside it would roll back the family revocation that
        reuse detection depends on.
        """
        token_hash = self._refresh_token_service.hash(refresh_token)
        failure = False
        result: AuthenticationResult | None = None
        reuse_detected = False
        expired = False
        inactive_or_unverified = False
        family_revoked = False

        async with self._unit_of_work.transaction() as work:
            # Unlocked lookup to learn the owner, then lock user row before the
            # session row, the same lock order as login and password reset.
            candidate = await work.sessions.get_by_token_hash(token_hash)
            if candidate is None:
                failure = True
            else:
                user = await work.users.get_by_id_for_update(candidate.user_id)
                presented = await work.sessions.get_by_token_hash_for_update(token_hash)
                now = self._clock()
                if presented is None:
                    failure = True
                elif presented.revoked_at is not None:
                    # A revoked token was presented again: it was probably
                    # stolen, so end every session descended from the login.
                    await work.sessions.revoke_family(presented.token_family_id)
                    reuse_detected = True
                    family_revoked = True
                    failure = True
                elif presented.expires_at <= now:
                    await work.sessions.revoke(presented.id)
                    expired = True
                    failure = True
                elif user is None or not user.is_active or not user.is_verified:
                    await work.sessions.revoke_family(presented.token_family_id)
                    inactive_or_unverified = True
                    family_revoked = True
                    failure = True
                else:
                    replacement_refresh_token = self._refresh_token_service.generate()
                    replacement_id = uuid4()
                    replacement = RefreshSession.create(
                        user.id,
                        self._refresh_token_service.hash(replacement_refresh_token),
                        presented.token_family_id,
                        now + self._config.refresh_token_lifetime,
                        session_id=replacement_id,
                    )
                    await work.sessions.add(replacement)

                    revoked = await work.sessions.revoke(
                        presented.id,
                        replaced_by_session_id=replacement_id,
                    )
                    # A concurrent request already rotated this token: two
                    # holders used it, so treat it as reuse.
                    if not revoked:
                        await work.sessions.revoke_family(presented.token_family_id)
                        family_revoked = True
                        failure = True
                    else:
                        access_token = self._token_service.create_access_token(
                            user.id,
                            str(replacement_id),
                        )
                        result = AuthenticationResult(
                            access_token,
                            replacement_refresh_token,
                            int(self._config.access_token_lifetime.total_seconds()),
                        )

        if reuse_detected:
            security_logger.warning("security_event_refresh_token_reuse_detected")
        elif expired:
            security_logger.info("security_event_refresh_session_expired")
        elif inactive_or_unverified:
            security_logger.warning("security_event_refresh_family_revoked")
        elif family_revoked:
            security_logger.warning("security_event_refresh_family_revoked")
        if failure or result is None:
            raise InvalidRefreshSessionError()
        return result

    async def logout(self, refresh_token: str) -> bool:
        token_hash = self._refresh_token_service.hash(refresh_token)
        revoked = False
        async with self._unit_of_work.transaction() as work:
            presented = await work.sessions.get_by_token_hash_for_update(token_hash)
            if presented is not None:
                revoked = await work.sessions.revoke(presented.id)
                # The cookie may hold a token that was already rotated (e.g. a
                # refresh raced the logout); end its live successor instead.
                if not revoked and presented.replaced_by_session_id is not None:
                    revoked = await work.sessions.revoke_active_descendant(presented.id)
        if revoked:
            security_logger.info("security_event_refresh_session_revoked")
        return revoked

    async def get_email(self, user_id: UserId) -> Email:
        async with self._unit_of_work.transaction() as work:
            user = await work.users.get_by_id(user_id)
        if user is None:
            raise UserNotFoundError
        return user.email

    async def logout_all(self, user_id: UserId) -> int:
        async with self._unit_of_work.transaction() as work:
            return await work.sessions.revoke_user_sessions(user_id)
