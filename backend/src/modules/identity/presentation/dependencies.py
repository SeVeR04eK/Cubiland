import secrets
from dataclasses import dataclass
from datetime import UTC, datetime
from typing import Annotated
from uuid import UUID

import structlog
from fastapi import Depends, HTTPException, Request, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.ext.asyncio import AsyncSession

from src.composition.identity import build_identity_unit_of_work
from src.composition.premium_access import PremiumSubscriptions
from src.core.config import settings
from src.core.request_language import request_language
from src.infrastructure.database.session import get_session
from src.infrastructure.redis import get_redis_client
from src.modules.identity.application.account_service import AccountService
from src.modules.identity.application.auth_service import AuthService
from src.modules.identity.application.contracts import GoogleProvider
from src.modules.identity.application.google_sign_in_service import (
    GoogleSignInService,
)
from src.modules.identity.application.password_reset_service import (
    PasswordResetService,
)
from src.modules.identity.application.registration_service import RegistrationService
from src.modules.identity.application.session_issuer import SessionIssuer
from src.modules.identity.application.session_service import SessionService
from src.modules.identity.domain.exceptions import InvalidAccessTokenError
from src.modules.identity.domain.value_objects.email import Email
from src.modules.identity.domain.value_objects.google_identity import GoogleIdentity
from src.modules.identity.domain.value_objects.role import Role
from src.modules.identity.infrastructure.account_login_throttle import (
    RedisAccountLoginThrottle,
)
from src.modules.identity.infrastructure.compromised_password import (
    PwnedPasswordsChecker,
)
from src.modules.identity.infrastructure.config import (
    build_access_token_service,
    load_identity_config,
)
from src.modules.identity.infrastructure.email_provider import build_email_provider
from src.modules.identity.infrastructure.google import GoogleOpenIdConnect
from src.modules.identity.infrastructure.password_hasher import (
    Argon2IdPasswordHasher,
)
from src.modules.identity.infrastructure.refresh_token import SecureRefreshTokenService
from src.modules.identity.infrastructure.repositories import (
    SqlAlchemyRefreshSessionRepository,
    SqlAlchemyUserRepository,
)
from src.modules.identity.presentation.cookies import (
    CSRF_COOKIE_NAME,
    CSRF_HEADER_NAME,
    GOOGLE_COOKIE_SECONDS,
    GOOGLE_IDENTITY_COOKIE_NAME,
    REFRESH_COOKIE_PATH,
)
from src.modules.identity.presentation.sealed_cookies import FernetSeal
from src.shared.clock import SystemClock
from src.shared.domain import InvalidUserIdError, UserId
from src.shared.language import Language

bearer_scheme = HTTPBearer(auto_error=False)
security_logger = structlog.get_logger("security")

GOOGLE_CALLBACK_PATH = f"{REFRESH_COOKIE_PATH}/google/callback"


@dataclass(frozen=True, slots=True)
class AuthenticatedUser:
    id: UserId
    roles: tuple[Role, ...]
    session_id: UUID


# Wire concrete adapters into the services per request (HTTP bootstrap).
#
# Identity's own adapters are wired here. The unit of work comes from the
# composition root because it includes another module's adapter; importing
# ``src.composition`` is an intentional bootstrap dependency, so this file is the
# one place in Identity that reaches User Profiles, and only indirectly. Don't
# inline that wiring here.


async def get_registration_service(
    session: Annotated[AsyncSession, Depends(get_session)],
    language: Annotated[Language, Depends(request_language)],
) -> RegistrationService:
    return RegistrationService(
        unit_of_work=build_identity_unit_of_work(session),
        password_hasher=Argon2IdPasswordHasher(),
        clock=SystemClock(),
        email_provider=build_email_provider(),
        compromised_password_checker=_compromised_password_checker(),
        frontend_url=settings.frontend_url,
        language=language,
    )


async def get_password_reset_service(
    session: Annotated[AsyncSession, Depends(get_session)],
    language: Annotated[Language, Depends(request_language)],
) -> PasswordResetService:
    return PasswordResetService(
        unit_of_work=build_identity_unit_of_work(session),
        password_hasher=Argon2IdPasswordHasher(),
        config=load_identity_config(),
        clock=SystemClock(),
        compromised_password_checker=_compromised_password_checker(),
        frontend_url=settings.frontend_url,
        language=language,
    )


async def get_auth_service(
    session: Annotated[AsyncSession, Depends(get_session)],
) -> AuthService:
    return AuthService(
        unit_of_work=build_identity_unit_of_work(session),
        password_hasher=Argon2IdPasswordHasher(),
        token_service=build_access_token_service(),
        refresh_token_service=SecureRefreshTokenService(),
        config=load_identity_config(),
        clock=SystemClock(),
        account_login_throttle=_account_login_throttle(),
    )


async def get_account_service(
    session: Annotated[AsyncSession, Depends(get_session)],
    language: Annotated[Language, Depends(request_language)],
) -> AccountService:
    return AccountService(
        unit_of_work=build_identity_unit_of_work(session),
        password_hasher=Argon2IdPasswordHasher(),
        clock=SystemClock(),
        compromised_password_checker=_compromised_password_checker(),
        account_login_throttle=_account_login_throttle(),
        subscriptions=PremiumSubscriptions(session),
        frontend_url=settings.frontend_url,
        language=language,
    )


async def get_google_provider() -> GoogleProvider:
    if settings.google_client_id is None or settings.google_client_secret is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND)
    return GoogleOpenIdConnect(
        settings.google_client_id,
        settings.google_client_secret.get_secret_value(),
        # Below the address of the website, because the API has the same one there.
        f"{settings.frontend_url.rstrip('/')}{GOOGLE_CALLBACK_PATH}",
    )


async def get_google_sign_in_service(
    provider: Annotated[GoogleProvider, Depends(get_google_provider)],
    session: Annotated[AsyncSession, Depends(get_session)],
) -> GoogleSignInService:
    return GoogleSignInService(
        unit_of_work=build_identity_unit_of_work(session),
        provider=provider,
        issuer=SessionIssuer(
            build_access_token_service(),
            SecureRefreshTokenService(),
            load_identity_config(),
        ),
        clock=SystemClock(),
    )


def google_seal(purpose: str) -> FernetSeal:
    if settings.jwt_secret_key is None:
        raise RuntimeError("JWT_SECRET_KEY must be configured.")
    return FernetSeal(
        settings.jwt_secret_key.get_secret_value(),
        purpose,
        GOOGLE_COOKIE_SECONDS,
        SystemClock(),
    )


async def get_google_identity(request: Request) -> GoogleIdentity | None:
    """Who the browser has just shown to be at Google, if anyone."""
    content = google_seal(GOOGLE_IDENTITY_COOKIE_NAME).open(
        request.cookies.get(GOOGLE_IDENTITY_COOKIE_NAME)
    )
    return (
        GoogleIdentity(content["subject"], Email(content["email"])) if content else None
    )


async def get_session_service(
    session: Annotated[AsyncSession, Depends(get_session)],
) -> SessionService:
    return SessionService(build_identity_unit_of_work(session), SystemClock())


def _compromised_password_checker() -> PwnedPasswordsChecker | None:
    return (
        PwnedPasswordsChecker() if settings.compromised_password_check_enabled else None
    )


def _account_login_throttle() -> RedisAccountLoginThrottle | None:
    # None when Redis/LOGIN_ABUSE_HMAC_KEY are not configured (allowed outside
    # production), which turns account-aware login throttling off.
    redis_client = get_redis_client()
    return RedisAccountLoginThrottle(redis_client) if redis_client is not None else None


async def validate_cookie_request(request: Request) -> None:
    """CSRF guard for endpoints authenticated by the refresh cookie.

    Requires an allowed Origin header and a CSRF header equal to the CSRF
    cookie (double-submit); a cross-site page can do neither.
    """
    origin = request.headers.get("origin")
    allowed = set(settings.cors_origin_list)
    if origin not in allowed:
        security_logger.warning("security_event_authorization_failure", reason="origin")
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN)

    csrf_header = request.headers.get(CSRF_HEADER_NAME)
    csrf_cookie = request.cookies.get(CSRF_COOKIE_NAME)
    if (
        not csrf_header
        or not csrf_cookie
        or not secrets.compare_digest(csrf_header, csrf_cookie)
    ):
        security_logger.warning("security_event_authorization_failure", reason="csrf")
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN)


async def get_current_user(
    credentials: Annotated[
        HTTPAuthorizationCredentials | None,
        Depends(bearer_scheme),
    ],
    session: Annotated[AsyncSession, Depends(get_session)],
) -> AuthenticatedUser:
    """Authenticate the bearer token against current DB state.

    A valid JWT signature is not enough: the user must still be active and
    verified, and the refresh session named by the ``sid`` claim must be live.
    This makes logout and revocation take effect immediately instead of at
    access-token expiry.
    """
    if credentials is None:
        security_logger.warning(
            "security_event_authorization_failure",
            reason="missing_access_token",
        )
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED)

    token_service = build_access_token_service()
    try:
        payload = token_service.decode_access_token(credentials.credentials)
        user_id = UserId.parse(str(payload["sub"]))
        session_id = str(payload["sid"])
    except InvalidAccessTokenError, InvalidUserIdError, KeyError, ValueError:
        security_logger.warning(
            "security_event_authorization_failure",
            reason="invalid_access_token",
        )
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED) from None

    user_repository = SqlAlchemyUserRepository(session)
    session_repository = SqlAlchemyRefreshSessionRepository(session)
    user = await user_repository.get_by_id(user_id)
    if user is None or not user.is_active:
        security_logger.warning(
            "security_event_authorization_failure",
            reason="inactive_or_missing_user",
        )
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN)
    if not user.is_verified:
        security_logger.warning(
            "security_event_authorization_failure",
            reason="unverified_user",
        )
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN)

    try:
        session_uuid = UUID(session_id)
    except ValueError, TypeError:
        security_logger.warning(
            "security_event_authorization_failure",
            reason="invalid_session_id",
        )
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED) from None

    session_record = await session_repository.get_by_id(session_uuid)
    if session_record is None or not session_record.is_valid_for(
        user_id, at=datetime.now(UTC)
    ):
        security_logger.warning(
            "security_event_authorization_failure",
            reason="invalid_or_revoked_session",
        )
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED)

    roles = await user_repository.get_roles(user_id)
    # The reads above began a transaction on the session that the whole request
    # shares. End it here, because the units of work open their own with
    # session.begin(), which fails while another one is open.
    await session.rollback()
    return AuthenticatedUser(id=user_id, roles=roles, session_id=session_uuid)


async def get_optional_user(
    credentials: Annotated[
        HTTPAuthorizationCredentials | None,
        Depends(bearer_scheme),
    ],
    session: Annotated[AsyncSession, Depends(get_session)],
) -> AuthenticatedUser | None:
    """The same for what visitors can use too. An invalid token is still refused."""
    return await get_current_user(credentials, session) if credentials else None


def require_role(*allowed_roles: Role):
    async def dependency(
        user: Annotated[AuthenticatedUser, Depends(get_current_user)],
    ) -> AuthenticatedUser:
        if not any(role in allowed_roles for role in user.roles):
            security_logger.warning(
                "security_event_authorization_failure",
                reason="role",
            )
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN)
        return user

    return dependency
