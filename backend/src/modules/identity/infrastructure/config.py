from dataclasses import dataclass
from datetime import timedelta

from src.core.config import settings
from src.modules.identity.infrastructure.token_service import JwtAccessTokenService


@dataclass(frozen=True, slots=True)
class IdentityRuntimeConfig:
    access_token_lifetime: timedelta
    refresh_token_lifetime: timedelta
    password_reset_token_lifetime: timedelta = timedelta(minutes=15)


def load_identity_config() -> IdentityRuntimeConfig:
    return IdentityRuntimeConfig(
        access_token_lifetime=timedelta(minutes=settings.access_token_minutes),
        refresh_token_lifetime=timedelta(days=settings.refresh_token_days),
        password_reset_token_lifetime=timedelta(
            minutes=settings.password_reset_token_minutes
        ),
    )


def build_access_token_service() -> JwtAccessTokenService:
    if settings.jwt_secret_key is None:
        raise RuntimeError("JWT_SECRET_KEY must be configured.")
    return JwtAccessTokenService(
        secret=settings.jwt_secret_key.get_secret_value(),
        issuer=settings.jwt_issuer,
        audience=settings.jwt_audience,
        lifetime=timedelta(minutes=settings.access_token_minutes),
    )
