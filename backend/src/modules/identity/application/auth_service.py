from uuid import uuid4

import structlog

from src.modules.identity.application.contracts import (
    AccessTokenService,
    AccountLoginThrottle,
    CompromisedPasswordChecker,
    IdentityClock,
    IdentityConfig,
    PasswordHasher,
    RefreshTokenService,
)
from src.modules.identity.application.password_policy import validate_password
from src.modules.identity.application.unit_of_work import IdentityUnitOfWork
from src.modules.identity.domain.entities.refresh_session import RefreshSession
from src.modules.identity.domain.entities.user import User
from src.modules.identity.domain.exceptions import (
    AccountThrottleUnavailableError,
    CompromisedPasswordCheckUnavailableError,
    EmailAlreadyExistsError,
    InactiveUserError,
    InvalidCredentialsError,
    InvalidPasswordError,
    InvalidRefreshSessionError,
    LoginRateLimitExceededError,
    UnverifiedUserError,
)
from src.modules.identity.domain.value_objects.email import Email
from src.modules.identity.domain.value_objects.role import Role
from src.modules.identity.domain.value_objects.user_id import UserId
from src.modules.user_profiles.domain import (
    Username,
    UsernameAlreadyExistsError,
    UserProfile,
)

security_logger = structlog.get_logger("security")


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
    ) -> None:
        self._unit_of_work = unit_of_work
        self._password_hasher = password_hasher
        self._token_service = token_service
        self._refresh_token_service = refresh_token_service
        self._config = config
        self._clock = clock.now
        self._compromised_password_checker = compromised_password_checker
        self._account_login_throttle = account_login_throttle

    async def register(
        self,
        email: str,
        password: str,
        username: str,
        display_name: str | None,
    ) -> tuple[User, UserProfile]:
        account_email = Email(email)
        username_value = Username(username)
        validate_password(password)
        if self._compromised_password_checker is not None:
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

        async with self._unit_of_work.transaction() as work:
            if await work.users.get_by_email(account_email) is not None:
                raise EmailAlreadyExistsError()
            if await work.profiles.get_by_username(username_value) is not None:
                raise UsernameAlreadyExistsError()

            user = User.create(
                account_email,
                self._password_hasher.hash(password),
            )
            profile = UserProfile.create(
                user.id,
                username_value,
                display_name or str(username_value),
            )
            await work.users.add(user)
            await work.users.assign_role(user.id, Role.USER)
            await work.profiles.add(profile)

        return user, profile

    async def login(self, email: str, password: str, client_ip: str) -> AuthenticationResult:
        account_email = Email(email)
        if self._account_login_throttle is not None:
            try:
                if await self._account_login_throttle.is_limited(email, client_ip):
                    raise LoginRateLimitExceededError()
            except AccountThrottleUnavailableError:
                raise AccountThrottleUnavailableError(
                    "Login throttling is temporarily unavailable."
                ) from None

        created_session_id: str | None = None
        try:
            async with self._unit_of_work.transaction() as work:
                user = await work.users.get_by_email(account_email)
                if user is None:
                    if self._account_login_throttle is not None:
                        await self._account_login_throttle.record_failure(email, client_ip)
                    raise InvalidCredentialsError()
                if not self._password_hasher.verify(password, user.password_hash):
                    if self._account_login_throttle is not None:
                        await self._account_login_throttle.record_failure(email, client_ip)
                    raise InvalidCredentialsError()
                if not user.is_active:
                    raise InactiveUserError()
                if not user.is_verified:
                    raise UnverifiedUserError()

                if self._password_hasher.needs_rehash(user.password_hash):
                    changed = user.change_password_hash(
                        self._password_hasher.hash(password)
                    )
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

            if self._account_login_throttle is not None:
                try:
                    await self._account_login_throttle.clear(email, client_ip)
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
        token_hash = self._refresh_token_service.hash(refresh_token)
        failure = False
        result: AuthenticationResult | None = None
        reuse_detected = False
        expired = False
        inactive_or_unverified = False
        family_revoked = False

        async with self._unit_of_work.transaction() as work:
            presented = await work.sessions.get_by_token_hash_for_update(token_hash)
            now = self._clock()
            if presented is None:
                failure = True
            elif presented.revoked_at is not None:
                await work.sessions.revoke_family(presented.token_family_id)
                reuse_detected = True
                family_revoked = True
                failure = True
            elif presented.expires_at <= now:
                await work.sessions.revoke(presented.id)
                expired = True
                failure = True
            else:
                user = await work.users.get_by_id(presented.user_id)
                if user is None or not user.is_active or not user.is_verified:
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
        if revoked:
            security_logger.info("security_event_refresh_session_revoked")
        return revoked

    async def logout_all(self, user_id: UserId) -> int:
        async with self._unit_of_work.transaction() as work:
            return await work.sessions.revoke_user_sessions(user_id)
