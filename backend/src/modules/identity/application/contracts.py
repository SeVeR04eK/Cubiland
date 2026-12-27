from datetime import datetime, timedelta
from typing import Protocol, TypeAlias

from src.modules.identity.domain.value_objects.email import Email
from src.modules.identity.domain.value_objects.google_identity import GoogleIdentity
from src.modules.identity.domain.value_objects.password_hash import PasswordHash
from src.shared.domain import UserId

# A login is by email or by username. The username is the normalized string
# returned by ``AccountProfiles.normalize_username``: usernames are owned by the
# profiles module, so Identity does not use its Username value object.
LoginIdentifier: TypeAlias = Email | str


class AccessTokenService(Protocol):
    def create_access_token(
        self,
        user_id: UserId,
        session_id: str,
    ) -> str: ...

    def decode_access_token(self, token: str) -> dict[str, object]: ...


class PasswordHasher(Protocol):
    def hash(self, password: str) -> PasswordHash: ...

    def verify(self, password: str, password_hash: PasswordHash) -> bool: ...

    def needs_rehash(self, password_hash: PasswordHash) -> bool: ...


class RefreshTokenService(Protocol):
    def generate(self) -> str: ...

    def hash(self, refresh_token: str) -> str: ...


class CompromisedPasswordChecker(Protocol):
    async def is_compromised(self, password: str) -> bool: ...


class AccountLoginThrottle(Protocol):
    async def is_limited(self, identity: LoginIdentifier, client_ip: str) -> bool: ...
    async def record_failure(
        self, identity: LoginIdentifier, client_ip: str
    ) -> None: ...
    async def clear(self, identity: LoginIdentifier, client_ip: str) -> None: ...


class Subscriptions(Protocol):
    async def end(self, user_id: UserId) -> None:
        """End what the user pays for, at once.

        Raises ``SubscriptionNotEndedError`` if that is not possible now.
        """
        ...


class EmailProvider(Protocol):
    async def send(
        self,
        recipient: str,
        subject: str,
        body: str,
        unsubscribe_url: str | None = None,
    ) -> None:
        """Send the email.

        Mail programs offer to unsubscribe if there is an address for it, which a
        POST request to that address does (RFC 8058).
        """
        ...


class GoogleProvider(Protocol):
    """Google's part of the sign-in, which is OpenID Connect."""

    def authorization_url(self, *, state: str, nonce: str, code_challenge: str) -> str:
        """Where the user tells Google that this app may know who they are."""
        ...

    async def identify(
        self, code: str, *, nonce: str, code_verifier: str
    ) -> GoogleIdentity:
        """Say whose code this is, which the browser has brought back from Google.

        Raises ``GoogleSignInError`` if Google does not accept it.
        """
        ...


class IdentityClock(Protocol):
    def now(self) -> datetime: ...


class IdentityConfig(Protocol):
    @property
    def access_token_lifetime(self) -> timedelta: ...

    @property
    def refresh_token_lifetime(self) -> timedelta: ...

    @property
    def password_reset_token_lifetime(self) -> timedelta: ...
