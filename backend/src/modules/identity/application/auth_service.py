from dataclasses import dataclass
from datetime import datetime
from enum import Enum, auto
from uuid import UUID, uuid4

import structlog

from src.modules.identity.application.contracts import (
    AccessTokenService,
    AccountLoginThrottle,
    IdentityClock,
    IdentityConfig,
    LoginIdentifier,
    PasswordHasher,
    RefreshTokenService,
)
from src.modules.identity.application.passwords import hash_password, verify_password
from src.modules.identity.application.unit_of_work import IdentityUnitOfWork
from src.modules.identity.domain.entities.refresh_session import RefreshSession
from src.modules.identity.domain.entities.user import User
from src.modules.identity.domain.exceptions import (
    AccountThrottleUnavailableError,
    InactiveUserError,
    InvalidCredentialsError,
    InvalidRefreshSessionError,
    LoginRateLimitExceededError,
    UnverifiedUserError,
)
from src.modules.identity.domain.value_objects.device import Device
from src.modules.identity.domain.value_objects.email import Email
from src.shared.domain import UserId

security_logger = structlog.get_logger("security")


@dataclass(frozen=True, slots=True)
class AuthenticationResult:
    access_token: str
    refresh_token: str
    access_token_expires_in: int


class _Rejection(Enum):
    """Why a refresh token was not accepted."""

    UNKNOWN = auto()
    REUSED = auto()
    EXPIRED = auto()
    FAMILY_REVOKED = auto()


class AuthService:
    """Signs users in and out, and keeps them signed in.

    Depends only on the Protocols in ``contracts`` and ``unit_of_work``; concrete
    adapters are wired in ``presentation.dependencies``.
    """

    def __init__(
        self,
        unit_of_work: IdentityUnitOfWork,
        password_hasher: PasswordHasher,
        token_service: AccessTokenService,
        refresh_token_service: RefreshTokenService,
        config: IdentityConfig,
        clock: IdentityClock,
        account_login_throttle: AccountLoginThrottle | None = None,
    ) -> None:
        self._unit_of_work = unit_of_work
        self._password_hasher = password_hasher
        self._token_service = token_service
        self._refresh_token_service = refresh_token_service
        self._config = config
        self._clock = clock.now
        self._account_login_throttle = account_login_throttle

    async def login(
        self,
        identifier: str,
        password: str,
        client_ip: str,
        device: Device | None = None,
    ) -> AuthenticationResult:
        login_identifier: LoginIdentifier = (
            Email(identifier)
            if "@" in identifier
            else self._unit_of_work.profiles.normalize_username(identifier)
        )
        throttle = self._account_login_throttle

        async with self._unit_of_work.transaction() as work:
            user = await _lock_user(work, login_identifier)
            # Key the throttle on the account's email when it exists, so
            # attempts by email and by username share one counter.
            throttle_identity = user.email if user is not None else login_identifier
            if throttle is not None and await throttle.is_limited(
                throttle_identity, client_ip
            ):
                raise LoginRateLimitExceededError()

            # Failures for unknown accounts are counted too, so throttling
            # behaves the same whether or not the account exists.
            if user is None or not await verify_password(
                self._password_hasher, password, user.password_hash
            ):
                if throttle is not None:
                    await throttle.record_failure(throttle_identity, client_ip)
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
                replacement_hash = await hash_password(self._password_hasher, password)
                if user.upgrade_password_hash(replacement_hash):
                    await work.users.update(user)

            if not await work.users.get_roles(user.id):
                raise InvalidCredentialsError()

            session, result = self._new_session(user.id, uuid4(), self._clock(), device)
            await work.sessions.add(session)

        # The failure counter is reset only after the session has committed.
        if throttle is not None:
            try:
                await throttle.clear(throttle_identity, client_ip)
            except AccountThrottleUnavailableError:
                # The client gets an error, so nobody would use the new session.
                async with self._unit_of_work.transaction() as work:
                    await work.sessions.revoke(session.id)
                raise
        return result

    async def refresh(
        self, refresh_token: str, device: Device | None = None
    ) -> AuthenticationResult:
        """Rotate a refresh token, detecting reuse of an already-rotated one."""
        token_hash = self._refresh_token_service.hash(refresh_token)
        # A rejection is returned and raised only after the transaction commits:
        # raising it inside would roll back the family revocation that reuse
        # detection depends on.
        async with self._unit_of_work.transaction() as work:
            result = await self._rotate(work, token_hash, device)

        if isinstance(result, AuthenticationResult):
            return result
        if result is _Rejection.REUSED:
            security_logger.warning("security_event_refresh_token_reuse_detected")
        elif result is _Rejection.EXPIRED:
            security_logger.info("security_event_refresh_session_expired")
        elif result is _Rejection.FAMILY_REVOKED:
            security_logger.warning("security_event_refresh_family_revoked")
        raise InvalidRefreshSessionError()

    async def _rotate(
        self, work: IdentityUnitOfWork, token_hash: str, device: Device | None
    ) -> AuthenticationResult | _Rejection:
        # Unlocked lookup to learn the owner, then lock user row before the
        # session row, the same lock order as login and password reset.
        candidate = await work.sessions.get_by_token_hash(token_hash)
        if candidate is None:
            return _Rejection.UNKNOWN
        user = await work.users.get_by_id_for_update(candidate.user_id)
        presented = await work.sessions.get_by_token_hash_for_update(token_hash)
        now = self._clock()
        if presented is None:
            return _Rejection.UNKNOWN
        if presented.revoked_at is not None:
            # A revoked token was presented again: it was probably stolen, so
            # end every session descended from the login.
            await work.sessions.revoke_family(presented.token_family_id)
            return _Rejection.REUSED
        if presented.expires_at <= now:
            await work.sessions.revoke(presented.id)
            return _Rejection.EXPIRED
        if user is None or not user.is_active or not user.is_verified:
            await work.sessions.revoke_family(presented.token_family_id)
            return _Rejection.FAMILY_REVOKED

        replacement, result = self._new_session(
            user.id, presented.token_family_id, now, device
        )
        await work.sessions.add(replacement)
        if not await work.sessions.revoke(
            presented.id, replaced_by_session_id=replacement.id
        ):
            # A concurrent request already rotated this token: two holders used
            # it, so treat it as reuse.
            await work.sessions.revoke_family(presented.token_family_id)
            return _Rejection.FAMILY_REVOKED
        return result

    def _new_session(
        self, user_id: UserId, family_id: UUID, now: datetime, device: Device | None
    ) -> tuple[RefreshSession, AuthenticationResult]:
        """A session to store, and the tokens with which the client uses it."""
        refresh_token = self._refresh_token_service.generate()
        session = RefreshSession.create(
            user_id,
            self._refresh_token_service.hash(refresh_token),
            family_id,
            now + self._config.refresh_token_lifetime,
            device=device,
        )
        return session, AuthenticationResult(
            self._token_service.create_access_token(user_id, str(session.id)),
            refresh_token,
            int(self._config.access_token_lifetime.total_seconds()),
        )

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

    async def logout_all(self, user_id: UserId) -> int:
        async with self._unit_of_work.transaction() as work:
            return await work.sessions.revoke_user_sessions(user_id)


async def _lock_user(
    work: IdentityUnitOfWork, identifier: LoginIdentifier
) -> User | None:
    if isinstance(identifier, Email):
        return await work.users.get_by_email_for_update(identifier)
    # Usernames belong to the profiles module: resolve the name to an account id
    # there, then lock the account row here. The profile row is not locked, so a
    # concurrent rename can at most make this login act on the account the name
    # named when it was read. Every check of the login runs on the locked row.
    user_id = await work.profiles.find_user_id_by_username(identifier)
    if user_id is None:
        return None
    return await work.users.get_by_id_for_update(user_id)
