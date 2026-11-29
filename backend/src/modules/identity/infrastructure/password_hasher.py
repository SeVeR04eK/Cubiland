from argon2 import PasswordHasher as Argon2PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError, VerifyMismatchError
from argon2.low_level import Type

from src.core.config import settings
from src.modules.identity.domain.value_objects.password_hash import PasswordHash


class Argon2IdPasswordHasher:
    def __init__(self) -> None:
        self._hasher = Argon2PasswordHasher(
            time_cost=settings.argon2_time_cost,
            memory_cost=settings.argon2_memory_cost,
            parallelism=settings.argon2_parallelism,
            hash_len=32,
            salt_len=16,
            type=Type.ID,
        )

    def hash(self, password: str) -> PasswordHash:
        if not isinstance(password, str) or not password:
            raise ValueError("Password must be a non-empty string.")
        return PasswordHash(self._hasher.hash(password))

    def verify(self, password: str, password_hash: PasswordHash) -> bool:
        try:
            return self._hasher.verify(password_hash.value, password)
        except InvalidHashError, VerificationError, VerifyMismatchError:
            return False

    def needs_rehash(self, password_hash: PasswordHash) -> bool:
        try:
            return self._hasher.check_needs_rehash(password_hash.value)
        except InvalidHashError, VerificationError:
            return True
