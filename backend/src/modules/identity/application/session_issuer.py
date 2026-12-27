from dataclasses import dataclass
from datetime import datetime
from uuid import UUID

from src.modules.identity.application.contracts import (
    AccessTokenService,
    IdentityConfig,
    RefreshTokenService,
)
from src.modules.identity.domain.entities.refresh_session import RefreshSession
from src.modules.identity.domain.value_objects.device import Device
from src.shared.domain import UserId


@dataclass(frozen=True, slots=True)
class AuthenticationResult:
    access_token: str
    refresh_token: str
    access_token_expires_in: int


class SessionIssuer:
    """Makes the sessions of users whose identity has been checked."""

    def __init__(
        self,
        token_service: AccessTokenService,
        refresh_token_service: RefreshTokenService,
        config: IdentityConfig,
    ) -> None:
        self._token_service = token_service
        self._refresh_token_service = refresh_token_service
        self._config = config

    def issue(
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
