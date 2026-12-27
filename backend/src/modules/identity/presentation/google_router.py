"""Signing in with Google.

The website asks for the address of Google's page and opens it. Google leads back to
the callback, which looks who it is and opens the page of the website that follows.
"""

from typing import Annotated
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit

import structlog
from fastapi import (
    APIRouter,
    Depends,
    HTTPException,
    Request,
    Response,
    status,
)
from fastapi.responses import RedirectResponse

from src.core.config import settings
from src.core.rate_limiting import client_ip as resolve_client_ip
from src.core.rate_limiting import limiter
from src.modules.identity.application.account_service import AccountService
from src.modules.identity.application.exceptions import (
    GoogleSignInError,
    InvalidAccountProfileError,
    UsernameUnavailableError,
)
from src.modules.identity.application.google_sign_in_service import (
    GoogleFlow,
    GoogleSignInService,
    Unknown,
)
from src.modules.identity.domain.exceptions import (
    EmailAlreadyExistsError,
    GoogleAccountTakenError,
    InactiveUserError,
)
from src.modules.identity.domain.value_objects.google_identity import GoogleIdentity
from src.modules.identity.presentation.cookies import (
    GOOGLE_FLOW_COOKIE_NAME,
    GOOGLE_IDENTITY_COOKIE_NAME,
    clear_google_cookie,
    set_auth_cookies,
    set_google_cookie,
)
from src.modules.identity.presentation.dependencies import (
    AuthenticatedUser,
    get_account_service,
    get_current_user,
    get_google_identity,
    get_google_provider,
    get_google_sign_in_service,
    google_seal,
)
from src.modules.identity.presentation.router import confirmed_change
from src.modules.identity.presentation.schemas import (
    GoogleIdentityResponse,
    GooglePurpose,
    GoogleRegisterRequest,
    GoogleStartRequest,
    GoogleStartResponse,
    LoginResponse,
    PasswordProofRequest,
)
from src.modules.identity.presentation.user_agent import device_from_user_agent

router = APIRouter(
    prefix="/auth/google",
    tags=["auth"],
    dependencies=[Depends(get_google_provider)],
)
security_logger = structlog.get_logger("security")

LOGIN_PAGE = "/login"
CONNECT_PAGE = "/login/google"
REGISTER_PAGE = "/register/google"

# Browsers keep a 410 for good, although the user can come back from Google again.
NOT_STORED = {"Cache-Control": "no-store"}


async def required_google_identity(
    identity: Annotated[GoogleIdentity | None, Depends(get_google_identity)],
) -> GoogleIdentity:
    if identity is None:
        # It is kept for ten minutes. The user has to go to Google again.
        raise HTTPException(status_code=status.HTTP_410_GONE, headers=NOT_STORED)
    return identity


@router.post("/start")
@limiter.limit(settings.refresh_rate_limit)
async def start(
    request: Request,
    body: GoogleStartRequest,
    response: Response,
    google: Annotated[GoogleSignInService, Depends(get_google_sign_in_service)],
) -> GoogleStartResponse:
    url, flow = google.begin()
    set_google_cookie(
        response,
        GOOGLE_FLOW_COOKIE_NAME,
        google_seal(GOOGLE_FLOW_COOKIE_NAME).close(
            {
                "state": flow.state,
                "nonce": flow.nonce,
                "code_verifier": flow.code_verifier,
                "purpose": body.purpose.value,
                "return_to": body.return_to,
            }
        ),
    )
    return GoogleStartResponse(url=url)


@router.get("/callback", status_code=status.HTTP_303_SEE_OTHER)
@limiter.limit(settings.refresh_rate_limit)
async def callback(
    request: Request,
    google: Annotated[GoogleSignInService, Depends(get_google_sign_in_service)],
    state: str = "",
    code: str = "",
    error: str = "",
) -> RedirectResponse:
    """Google leads the browser here. It goes on to a page of the website.

    What has happened is in its address as `google`: `failed`, `cancelled`,
    `connect` (the password is needed) or `confirmed`. The pages for signing in
    also get the page that follows, as `from`.
    """
    kept = google_seal(GOOGLE_FLOW_COOKIE_NAME).open(
        request.cookies.get(GOOGLE_FLOW_COOKIE_NAME)
    )
    if kept is None:
        return _open(LOGIN_PAGE, "failed")
    purpose = GooglePurpose(kept["purpose"])
    page = kept["return_to"]
    if purpose is GooglePurpose.SIGN_IN:
        page = _before(LOGIN_PAGE, page)
    if error:
        return _open(page, "cancelled" if error == "access_denied" else "failed")

    flow = GoogleFlow(kept["state"], kept["nonce"], kept["code_verifier"])
    try:
        identity = await google.identify(flow, state, code)
        if purpose is GooglePurpose.CONNECT:
            return _remember(_open(page, "connect"), identity)
        if purpose is GooglePurpose.CONFIRM:
            return _remember(_open(page, "confirmed"), identity)
        result = await google.sign_in(identity, _device(request))
    except (GoogleSignInError, InactiveUserError) as problem:
        security_logger.warning(
            "security_event_google_sign_in_failed", reason=str(problem) or "inactive"
        )
        return _open(page, "failed")

    if result is Unknown.NEW:
        return _remember(_open(_before(REGISTER_PAGE, kept["return_to"])), identity)
    if isinstance(result, Unknown):
        return _remember(_open(_before(CONNECT_PAGE, kept["return_to"])), identity)
    response = _open(kept["return_to"])
    set_auth_cookies(response, result.refresh_token)
    security_logger.info("security_event_login_success", method="google")
    return response


@router.get("/identity")
async def get_identity(
    response: Response,
    identity: Annotated[GoogleIdentity, Depends(required_google_identity)],
) -> GoogleIdentityResponse:
    """The Google account with which the browser has just come back."""
    response.headers.update(NOT_STORED)
    return GoogleIdentityResponse(email=identity.email.value)


@router.post("/register", status_code=status.HTTP_201_CREATED)
@limiter.limit(settings.login_rate_limit)
async def register(
    request: Request,
    body: GoogleRegisterRequest,
    response: Response,
    identity: Annotated[GoogleIdentity, Depends(required_google_identity)],
    google: Annotated[GoogleSignInService, Depends(get_google_sign_in_service)],
) -> LoginResponse:
    """Create an account for a new user and sign them in."""
    try:
        result = await google.register(identity, body.username, _device(request))
    except EmailAlreadyExistsError, GoogleAccountTakenError, UsernameUnavailableError:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT) from None
    except InvalidAccountProfileError:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY) from None
    clear_google_cookie(response, GOOGLE_IDENTITY_COOKIE_NAME)
    set_auth_cookies(response, result.refresh_token)
    return LoginResponse(
        access_token=result.access_token, expires_in=result.access_token_expires_in
    )


@router.post("/connect", status_code=status.HTTP_204_NO_CONTENT)
@limiter.limit(settings.login_rate_limit)
async def connect(
    request: Request,
    body: PasswordProofRequest,
    response: Response,
    user: Annotated[AuthenticatedUser, Depends(get_current_user)],
    identity: Annotated[GoogleIdentity, Depends(required_google_identity)],
    accounts: Annotated[AccountService, Depends(get_account_service)],
) -> Response:
    """Let the Google account open the account of the user, too."""
    with confirmed_change():
        await accounts.connect_google(
            user.id, identity, body.password, resolve_client_ip(request)
        )
    clear_google_cookie(response, GOOGLE_IDENTITY_COOKIE_NAME)
    response.status_code = status.HTTP_204_NO_CONTENT
    return response


@router.post("/disconnect", status_code=status.HTTP_204_NO_CONTENT)
@limiter.limit(settings.login_rate_limit)
async def disconnect(
    request: Request,
    body: PasswordProofRequest,
    user: Annotated[AuthenticatedUser, Depends(get_current_user)],
    accounts: Annotated[AccountService, Depends(get_account_service)],
) -> Response:
    with confirmed_change():
        await accounts.disconnect_google(
            user.id, body.password, resolve_client_ip(request)
        )
    return Response(status_code=status.HTTP_204_NO_CONTENT)


def _device(request: Request):
    return device_from_user_agent(request.headers.get("user-agent"))


def _before(page: str, next_page: str) -> str:
    """The address of a page that leads on to another one after signing in."""
    return page if next_page == "/" else f"{page}?{urlencode({'from': next_page})}"


def _open(page: str, outcome: str | None = None) -> RedirectResponse:
    """Lead to a page of the website. What was needed for the way there goes."""
    parts = urlsplit(page)
    query = parse_qsl(parts.query)
    if outcome is not None:
        query.append(("google", outcome))
    url = urlunsplit(parts._replace(query=urlencode(query)))
    response = RedirectResponse(
        f"{settings.frontend_url.rstrip('/')}{url}",
        status_code=status.HTTP_303_SEE_OTHER,
    )
    clear_google_cookie(response, GOOGLE_FLOW_COOKIE_NAME)
    return response


def _remember(response: RedirectResponse, identity: GoogleIdentity) -> RedirectResponse:
    sealed = google_seal(GOOGLE_IDENTITY_COOKIE_NAME).close(
        {"subject": identity.subject, "email": identity.email.value}
    )
    set_google_cookie(response, GOOGLE_IDENTITY_COOKIE_NAME, sealed)
    return response
