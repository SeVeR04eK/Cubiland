from datetime import datetime, timedelta
from typing import Protocol

from src.modules.identity.domain.value_objects.password_hash import PasswordHash
from src.modules.identity.domain.value_objects.user_id import UserId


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


class IdentityClock(Protocol):
    def now(self) -> datetime: ...


class IdentityConfig(Protocol):
    @property
    def access_token_lifetime(self) -> timedelta: ...

    @property
    def refresh_token_lifetime(self) -> timedelta: ...
