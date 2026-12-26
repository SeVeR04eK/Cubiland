import asyncio
from concurrent.futures import ThreadPoolExecutor

from src.modules.identity.application.contracts import (
    CompromisedPasswordChecker,
    PasswordHasher,
)
from src.modules.identity.application.password_policy import validate_password
from src.modules.identity.domain.exceptions import (
    CompromisedPasswordCheckUnavailableError,
    InvalidPasswordError,
)
from src.modules.identity.domain.value_objects.password_hash import PasswordHash

# Argon2 hashing is CPU- and memory-heavy and would block the event loop, so it
# runs in threads. The small pool bounds how many hashes (each allocating
# ARGON2_MEMORY_COST KiB) run at once, which caps memory under a login flood.
_PASSWORD_WORKERS = ThreadPoolExecutor(
    max_workers=2,
    thread_name_prefix="identity-password",
)


async def hash_password(hasher: PasswordHasher, password: str) -> PasswordHash:
    return await asyncio.get_running_loop().run_in_executor(
        _PASSWORD_WORKERS,
        hasher.hash,
        password,
    )


async def verify_password(
    hasher: PasswordHasher,
    password: str,
    password_hash: PasswordHash,
) -> bool:
    return await asyncio.get_running_loop().run_in_executor(
        _PASSWORD_WORKERS,
        hasher.verify,
        password,
        password_hash,
    )


async def validate_new_password(
    checker: CompromisedPasswordChecker | None,
    password: str,
) -> None:
    validate_password(password)
    if checker is None:
        return
    try:
        compromised = await checker.is_compromised(password)
    except CompromisedPasswordCheckUnavailableError as error:
        raise CompromisedPasswordCheckUnavailableError(
            "Password security check is temporarily unavailable."
        ) from error
    if compromised:
        raise InvalidPasswordError("Password has appeared in a known password breach.")
