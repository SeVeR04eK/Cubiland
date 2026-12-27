"""The cookies that the browser and the frontend rely on.

Their names and paths are constants instead of settings, because none of them can
be changed in the backend alone.
"""

import secrets

from fastapi import Response

from src.core.config import settings

# The same names are in the frontend, in ``frontend/src/services/api/csrf.ts``.
CSRF_COOKIE_NAME = "cubiland_csrf"
CSRF_HEADER_NAME = "X-CSRF-Token"

# Has to match the prefix of the authentication routes: the browser sends the
# refresh cookie only to paths below it. So a proxy must not change that path.
REFRESH_COOKIE_PATH = "/api/v1/auth"

# What the browser keeps while the user is at Google, and afterwards who Google says
# they are, until they have chosen a username or given their password. Both are sealed.
GOOGLE_FLOW_COOKIE_NAME = "cubiland_google_flow"
GOOGLE_IDENTITY_COOKIE_NAME = "cubiland_google_identity"
GOOGLE_COOKIE_SECONDS = 10 * 60


def set_auth_cookies(response: Response, refresh_token: str) -> str:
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


def clear_auth_cookies(response: Response) -> None:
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


def set_google_cookie(response: Response, name: str, sealed: str) -> None:
    response.set_cookie(
        name,
        sealed,
        httponly=True,
        secure=settings.environment == "production",
        # Google leads back with a link, and with those the browser sends it.
        samesite="lax",
        max_age=GOOGLE_COOKIE_SECONDS,
        path=REFRESH_COOKIE_PATH,
    )


def clear_google_cookie(response: Response, name: str) -> None:
    response.delete_cookie(
        name,
        path=REFRESH_COOKIE_PATH,
        secure=settings.environment == "production",
        samesite="lax",
    )
