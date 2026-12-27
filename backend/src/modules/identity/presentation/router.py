import asyncio
import secrets
import time
from collections.abc import Iterator
from contextlib import contextmanager
from typing import Annotated
from uuid import UUID

import structlog
from fastapi import (
    APIRouter,
    Depends,
    HTTPException,
    Request,
    Response,
    status,
)

from src.core.config import settings
from src.core.rate_limiting import client_ip as resolve_client_ip
from src.core.rate_limiting import limiter
from src.modules.identity.application.account_service import AccountService
from src.modules.identity.application.auth_service import AuthService
from src.modules.identity.application.exceptions import (
    EmailDeliveryError,
    InvalidAccountProfileError,
    PasswordResetOutboxPersistenceError,
    SubscriptionNotEndedError,
    UsernameUnavailableError,
)
from src.modules.identity.application.password_reset_service import (
    PasswordResetService,
)
from src.modules.identity.application.registration_service import RegistrationService
from src.modules.identity.application.session_service import SessionService
from src.modules.identity.domain.exceptions import (
    AccountThrottleUnavailableError,
    CompromisedPasswordCheckUnavailableError,
    EmailAlreadyExistsError,
    InactiveUserError,
    InvalidCredentialsError,
    InvalidEmailChangeError,
    InvalidEmailError,
    InvalidEmailVerificationTokenError,
    InvalidPasswordError,
    InvalidRefreshSessionError,
    LoginRateLimitExceededError,
    UnverifiedUserError,
    UserNotFoundError,
)
from src.modules.identity.domain.value_objects.role import Role
from src.modules.identity.presentation.cookies import (
    CSRF_COOKIE_NAME,
    REFRESH_COOKIE_PATH,
)
from src.modules.identity.presentation.dependencies import (
    AuthenticatedUser,
    get_account_service,
    get_auth_service,
    get_current_user,
    get_password_reset_service,
    get_registration_service,
    get_session_service,
    validate_cookie_request,
)
from src.modules.identity.presentation.schemas import (
    AccountDeletionRequest,
    AccountProfileResponse,
    AccountResponse,
    EmailChangeConfirmRequest,
    EmailChangeRequest,
    LoginRequest,
    LoginResponse,
    PasswordChangeRequest,
    PasswordResetConfirmRequest,
    PasswordResetRequest,
    RegisterRequest,
    ResendVerificationRequest,
    SessionResponse,
    VerifyEmailRequest,
)
from src.modules.identity.presentation.user_agent import device_from_user_agent

router = APIRouter(prefix="/auth", tags=["auth"])
security_logger = structlog.get_logger("security")


def _set_auth_cookies(response: Response, refresh_token: str) -> str:
    """Set the refresh cookie and a fresh double-submit CSRF cookie.

    The refresh cookie is HttpOnly and scoped to the auth path, so browsers
    send it only to these endpoints. The CSRF cookie is deliberately readable
    by JavaScript on every path, so the frontend can echo it in the CSRF header
    (checked by ``validate_cookie_request``).
    """
    csrf_token = secrets.token_urlsafe(32)
    response.set_cookie(
        settings.refresh_cookie_name,
        refresh_token,
        httponly=True,
        secure=settings.environment == "production",
        samesite="lax",
        max_age=settings.refresh_token_days * 24 * 60 * 60,
        expires=settings.refresh_token_days * 24 * 60 * 60,
        path=REFRESH_COOKIE_PATH,
    )
    response.set_cookie(
        CSRF_COOKIE_NAME,
        csrf_token,
        httponly=False,
        secure=settings.environment == "production",
        samesite="lax",
        max_age=settings.refresh_token_days * 24 * 60 * 60,
        expires=settings.refresh_token_days * 24 * 60 * 60,
        path="/",
    )
    return csrf_token


def _clear_auth_cookies(response: Response) -> None:
    response.delete_cookie(
        settings.refresh_cookie_name,
        path=REFRESH_COOKIE_PATH,
        secure=settings.environment == "production",
        samesite="lax",
    )
    response.delete_cookie(
        CSRF_COOKIE_NAME,
        path="/",
        secure=settings.environment == "production",
        samesite="lax",
    )


@contextmanager
def _confirmed_change() -> Iterator[None]:
    """Translate the errors of changes that ask for the password again."""
    try:
        yield
    except InvalidCredentialsError:
        # Not 401, which tells clients that their session has ended.
        security_logger.warning("security_event_password_confirmation_failed")
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST) from None
    except UserNotFoundError:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND) from None
    except EmailAlreadyExistsError:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT) from None
    except InvalidEmailError, InvalidPasswordError:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY) from None
    except LoginRateLimitExceededError:
        security_logger.warning("security_event_login_account_throttled")
        raise HTTPException(status_code=status.HTTP_429_TOO_MANY_REQUESTS) from None
    except (
        AccountThrottleUnavailableError,
        CompromisedPasswordCheckUnavailableError,
        SubscriptionNotEndedError,
    ):
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE) from None


@router.post("/register", status_code=status.HTTP_201_CREATED)
@limiter.limit(settings.register_rate_limit)
async def register(
    request: Request,
    body: RegisterRequest,
    registration: Annotated[RegistrationService, Depends(get_registration_service)],
) -> AccountProfileResponse:
    try:
        user, profile = await registration.register(
            str(body.email),
            body.password,
            body.username,
            body.display_name,
        )
    except EmailAlreadyExistsError, UsernameUnavailableError:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT) from None
    except InvalidAccountProfileError, InvalidEmailError:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY) from None
    except InvalidPasswordError as error:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=str(error),
        ) from None
    except CompromisedPasswordCheckUnavailableError:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
        ) from None
    except EmailDeliveryError:
        security_logger.error("email_delivery_unavailable")
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
        ) from None

    return AccountProfileResponse(
        id=user.id.value,
        email=user.email.value,
        is_active=user.is_active,
        is_verified=user.is_verified,
        username=profile.username,
        display_name=profile.display_name,
        created_at=user.created_at,
        updated_at=user.updated_at,
    )


@router.post("/verify-email", status_code=status.HTTP_204_NO_CONTENT)
@limiter.limit(settings.email_verification_rate_limit)
async def verify_email(
    request: Request,
    body: VerifyEmailRequest,
    registration: Annotated[RegistrationService, Depends(get_registration_service)],
) -> Response:
    try:
        await registration.verify_email(body.token)
    except InvalidEmailVerificationTokenError:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST) from None
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/resend-verification", status_code=status.HTTP_204_NO_CONTENT)
@limiter.limit(settings.register_rate_limit)
async def resend_verification(
    request: Request,
    body: ResendVerificationRequest,
    registration: Annotated[RegistrationService, Depends(get_registration_service)],
) -> Response:
    try:
        await registration.resend_verification(body.email)
    except InvalidEmailError:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY) from None
    except EmailDeliveryError:
        # Still 204: the response must not differ by account state, and the
        # committed outbox row is retried by the Celery worker.
        security_logger.error("email_delivery_unavailable")
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/password/forgot", status_code=status.HTTP_204_NO_CONTENT)
@limiter.limit(settings.password_reset_rate_limit)
async def request_password_reset(
    request: Request,
    body: PasswordResetRequest,
    resets: Annotated[PasswordResetService, Depends(get_password_reset_service)],
) -> Response:
    start = time.perf_counter()
    try:
        await resets.request(body.email)
    except InvalidEmailError:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY) from None
    except PasswordResetOutboxPersistenceError:
        # Swallowed: an error only for existing accounts would reveal which
        # emails are registered.
        security_logger.error("password_reset_outbox_persistence_failed")
    # A minimum response-time floor reduces simple timing signals but is not
    # equivalent to constant-time processing.
    elapsed = time.perf_counter() - start
    if elapsed < 0.1:
        await asyncio.sleep(0.1 - elapsed)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/password/reset", status_code=status.HTTP_204_NO_CONTENT)
@limiter.limit(settings.password_reset_rate_limit)
async def reset_password(
    request: Request,
    body: PasswordResetConfirmRequest,
    resets: Annotated[PasswordResetService, Depends(get_password_reset_service)],
) -> Response:
    try:
        reset = await resets.reset(body.token, body.new_password)
    except InvalidPasswordError:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY) from None
    except CompromisedPasswordCheckUnavailableError:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE) from None
    if not reset:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST) from None
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/login", status_code=status.HTTP_200_OK)
@limiter.limit(settings.login_rate_limit)
async def login(
    request: Request,
    body: LoginRequest,
    response: Response,
    auth: Annotated[AuthService, Depends(get_auth_service)],
) -> LoginResponse:
    # Bad credentials, inactive and unverified accounts all return the same 401,
    # so a caller cannot learn account state; only the logs tell them apart.
    try:
        ip = resolve_client_ip(request)
        device = device_from_user_agent(request.headers.get("user-agent"))
        result = await auth.login(body.identifier, body.password, ip, device)
    except InvalidCredentialsError:
        security_logger.warning("security_event_failed_login")
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED) from None
    except InactiveUserError:
        security_logger.warning("security_event_failed_login", reason="inactive")
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED) from None
    except UnverifiedUserError:
        security_logger.warning("security_event_failed_login", reason="unverified")
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED) from None
    except LoginRateLimitExceededError:
        security_logger.warning("security_event_login_account_throttled")
        raise HTTPException(status_code=status.HTTP_429_TOO_MANY_REQUESTS) from None
    except AccountThrottleUnavailableError:
        security_logger.error("security_event_login_throttle_unavailable")
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE) from None
    except InvalidEmailError, InvalidAccountProfileError:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY) from None

    _set_auth_cookies(response, result.refresh_token)
    security_logger.info("security_event_login_success")
    return LoginResponse(
        access_token=result.access_token,
        expires_in=result.access_token_expires_in,
    )


@router.post(
    "/refresh",
    status_code=status.HTTP_200_OK,
    response_model=LoginResponse,
)
@limiter.limit(settings.refresh_rate_limit)
async def refresh(
    request: Request,
    response: Response,
    auth: Annotated[AuthService, Depends(get_auth_service)],
    _csrf: Annotated[None, Depends(validate_cookie_request)],
) -> Response | LoginResponse:
    refresh_token = request.cookies.get(settings.refresh_cookie_name)
    if refresh_token is None:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED)

    try:
        device = device_from_user_agent(request.headers.get("user-agent"))
        result = await auth.refresh(refresh_token, device)
    except InvalidRefreshSessionError:
        # Return the response instead of raising HTTPException: raising would
        # discard the Set-Cookie headers that clear the dead session's cookies.
        _clear_auth_cookies(response)
        security_logger.warning("security_event_refresh_rejected")
        response.status_code = status.HTTP_401_UNAUTHORIZED
        return response

    _set_auth_cookies(response, result.refresh_token)
    security_logger.info("security_event_refresh_session_created")
    return LoginResponse(
        access_token=result.access_token,
        expires_in=result.access_token_expires_in,
    )


@router.get("/sessions")
async def list_sessions(
    user: Annotated[AuthenticatedUser, Depends(get_current_user)],
    sessions: Annotated[SessionService, Depends(get_session_service)],
) -> list[SessionResponse]:
    """Where the user is signed in, the place used last first."""
    return [
        SessionResponse(
            id=session.token_family_id,
            browser=session.device.browser,
            system=session.device.system,
            # Each refresh creates a new row, and a browser in use refreshes
            # whenever its access token runs out.
            last_used_at=session.created_at,
            is_current=session.id == user.session_id,
        )
        for session in await sessions.list_sessions(user.id)
    ]


@router.delete("/sessions/{session_id}", status_code=status.HTTP_204_NO_CONTENT)
async def end_session(
    session_id: UUID,
    user: Annotated[AuthenticatedUser, Depends(get_current_user)],
    sessions: Annotated[SessionService, Depends(get_session_service)],
) -> Response:
    """Sign out of one place. Its access token stops working at once, too."""
    if not await sessions.end_session(user.id, session_id):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/account")
async def get_account(
    user: Annotated[AuthenticatedUser, Depends(get_current_user)],
    accounts: Annotated[AccountService, Depends(get_account_service)],
) -> AccountResponse:
    """What only the owner of the account sees; the profile leaves it out."""
    try:
        account = await accounts.get_account(user.id)
    except UserNotFoundError:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND) from None
    return AccountResponse(
        email=account.user.email.value,
        password_changed_at=account.user.password_changed_at,
        pending_email=account.pending_email.value if account.pending_email else None,
        is_admin=Role.ADMIN in user.roles,
    )


@router.post("/password/change", status_code=status.HTTP_204_NO_CONTENT)
@limiter.limit(settings.login_rate_limit)
async def change_password(
    request: Request,
    body: PasswordChangeRequest,
    response: Response,
    user: Annotated[AuthenticatedUser, Depends(get_current_user)],
    accounts: Annotated[AccountService, Depends(get_account_service)],
) -> Response:
    """Change the password and end every session, this one included."""
    with _confirmed_change():
        await accounts.change_password(
            user.id,
            body.current_password,
            body.new_password,
            resolve_client_ip(request),
        )
    _clear_auth_cookies(response)
    response.status_code = status.HTTP_204_NO_CONTENT
    return response


@router.post("/email/change", status_code=status.HTTP_204_NO_CONTENT)
@limiter.limit(settings.login_rate_limit)
async def request_email_change(
    request: Request,
    body: EmailChangeRequest,
    user: Annotated[AuthenticatedUser, Depends(get_current_user)],
    accounts: Annotated[AccountService, Depends(get_account_service)],
) -> Response:
    """Send a link to the new address, which replaces the old one once it is opened."""
    with _confirmed_change():
        await accounts.request_email_change(
            user.id, body.new_email, body.password, resolve_client_ip(request)
        )
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/account/delete", status_code=status.HTTP_204_NO_CONTENT)
@limiter.limit(settings.login_rate_limit)
async def delete_account(
    request: Request,
    body: AccountDeletionRequest,
    response: Response,
    user: Annotated[AuthenticatedUser, Depends(get_current_user)],
    accounts: Annotated[AccountService, Depends(get_account_service)],
) -> Response:
    """Delete the account with everything that belongs to it."""
    with _confirmed_change():
        await accounts.delete_account(
            user.id, body.password, resolve_client_ip(request)
        )
    _clear_auth_cookies(response)
    response.status_code = status.HTTP_204_NO_CONTENT
    return response


@router.post("/email/confirm", status_code=status.HTTP_204_NO_CONTENT)
@limiter.limit(settings.email_verification_rate_limit)
async def confirm_email_change(
    request: Request,
    body: EmailChangeConfirmRequest,
    accounts: Annotated[AccountService, Depends(get_account_service)],
) -> Response:
    try:
        await accounts.confirm_email_change(body.token)
    except InvalidEmailChangeError:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST) from None
    except EmailAlreadyExistsError:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT) from None
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT)
async def logout(
    request: Request,
    response: Response,
    auth: Annotated[AuthService, Depends(get_auth_service)],
    _csrf: Annotated[None, Depends(validate_cookie_request)],
) -> Response:
    refresh_token = request.cookies.get(settings.refresh_cookie_name)
    if refresh_token is not None:
        revoked = await auth.logout(refresh_token)
        if revoked:
            security_logger.info("security_event_logout_success")
        else:
            security_logger.info("security_event_logout_no_valid_session")
    else:
        security_logger.info("security_event_logout_no_refresh_cookie")

    _clear_auth_cookies(response)
    response.status_code = status.HTTP_204_NO_CONTENT
    return response


@router.post("/logout-all", status_code=status.HTTP_204_NO_CONTENT)
async def logout_all(
    response: Response,
    user: Annotated[AuthenticatedUser, Depends(get_current_user)],
    auth: Annotated[AuthService, Depends(get_auth_service)],
    _csrf: Annotated[None, Depends(validate_cookie_request)],
) -> Response:
    revoked_count = await auth.logout_all(user.id)
    if revoked_count:
        security_logger.info(
            "security_event_logout_all_success",
            revoked_session_count=revoked_count,
        )
    else:
        security_logger.info("security_event_logout_all_no_valid_sessions")
    _clear_auth_cookies(response)
    response.status_code = status.HTTP_204_NO_CONTENT
    return response
