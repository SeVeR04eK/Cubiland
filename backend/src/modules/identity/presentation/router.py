import secrets
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Request, Response, status

from src.core.config import settings
from src.modules.identity.application.auth_service import (
    IdentityAuthService,
)
from src.modules.identity.domain.exceptions import (
    EmailAlreadyExistsError,
    InactiveUserError,
    InvalidCredentialsError,
    InvalidPasswordError,
    InvalidRefreshSessionError,
    UnverifiedUserError,
)
from src.modules.identity.presentation.dependencies import (
    AuthenticatedUser,
    get_auth_service,
    get_current_user,
    validate_cookie_request,
)
from src.modules.identity.presentation.schemas import (
    AccountProfileResponse,
    LoginRequest,
    LoginResponse,
    RegisterRequest,
)
from src.modules.user_profiles.domain.exceptions import (
    InvalidUsernameError,
    InvalidUserProfileError,
    UsernameAlreadyExistsError,
)

router = APIRouter(prefix="/auth", tags=["auth"])


def _set_auth_cookies(response: Response, refresh_token: str) -> str:
    csrf_token = secrets.token_urlsafe(32)
    response.set_cookie(
        settings.refresh_cookie_name,
        refresh_token,
        httponly=True,
        secure=settings.environment == "production",
        samesite="lax",
        max_age=settings.refresh_token_days * 24 * 60 * 60,
        expires=settings.refresh_token_days * 24 * 60 * 60,
        path=settings.refresh_cookie_path,
    )
    response.set_cookie(
        settings.csrf_cookie_name,
        csrf_token,
        httponly=False,
        secure=settings.environment == "production",
        samesite="lax",
        max_age=settings.refresh_token_days * 24 * 60 * 60,
        expires=settings.refresh_token_days * 24 * 60 * 60,
        path="/",
    )
    return csrf_token


@router.post("/register", status_code=status.HTTP_201_CREATED)
async def register(
    request: RegisterRequest,
    auth: Annotated[IdentityAuthService, Depends(get_auth_service)],
) -> AccountProfileResponse:
    try:
        user, profile = await auth.register(
            str(request.email),
            request.password,
            request.username,
            request.display_name,
        )
    except EmailAlreadyExistsError:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT) from None
    except UsernameAlreadyExistsError, InvalidUsernameError, InvalidUserProfileError:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY) from None
    except InvalidPasswordError as error:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=str(error),
        ) from None

    return AccountProfileResponse(
        id=user.id.value,
        email=user.email.value,
        is_active=user.is_active,
        is_verified=user.is_verified,
        username=profile.username.value,
        display_name=profile.display_name,
        created_at=user.created_at,
        updated_at=user.updated_at,
    )


@router.post("/login", status_code=status.HTTP_200_OK)
async def login(
    request: LoginRequest,
    response: Response,
    auth: Annotated[IdentityAuthService, Depends(get_auth_service)],
) -> LoginResponse:
    try:
        result = await auth.login(str(request.email), request.password)
    except InvalidCredentialsError:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED) from None
    except InactiveUserError:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN) from None
    except UnverifiedUserError:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN) from None

    _set_auth_cookies(response, result.refresh_token)
    return LoginResponse(
        access_token=result.access_token,
        expires_in=result.access_token_expires_in,
    )


@router.post("/refresh", status_code=status.HTTP_200_OK)
async def refresh(
    request: Request,
    response: Response,
    auth: Annotated[IdentityAuthService, Depends(get_auth_service)],
    _csrf: Annotated[None, Depends(validate_cookie_request)],
) -> LoginResponse:
    refresh_token = request.cookies.get(settings.refresh_cookie_name)
    if refresh_token is None:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED)

    try:
        result = await auth.refresh(refresh_token)
    except InvalidRefreshSessionError:
        response.delete_cookie(
            settings.refresh_cookie_name,
            path=settings.refresh_cookie_path,
        )
        response.delete_cookie(settings.csrf_cookie_name, path="/")
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED) from None

    _set_auth_cookies(response, result.refresh_token)
    return LoginResponse(
        access_token=result.access_token,
        expires_in=result.access_token_expires_in,
    )


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT)
async def logout(
    request: Request,
    response: Response,
    auth: Annotated[IdentityAuthService, Depends(get_auth_service)],
    _csrf: Annotated[None, Depends(validate_cookie_request)],
) -> Response:
    refresh_token = request.cookies.get(settings.refresh_cookie_name)
    if refresh_token is not None:
        await auth.logout(refresh_token)

    response.delete_cookie(
        settings.refresh_cookie_name,
        path=settings.refresh_cookie_path,
    )
    response.delete_cookie(settings.csrf_cookie_name, path="/")
    return response


@router.post("/logout-all", status_code=status.HTTP_204_NO_CONTENT)
async def logout_all(
    response: Response,
    user: Annotated[AuthenticatedUser, Depends(get_current_user)],
    auth: Annotated[IdentityAuthService, Depends(get_auth_service)],
) -> Response:
    await auth.logout_all(user.id)
    response.delete_cookie(
        settings.refresh_cookie_name,
        path=settings.refresh_cookie_path,
    )
    response.delete_cookie(settings.csrf_cookie_name, path="/")
    return response
