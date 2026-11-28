import re
from dataclasses import dataclass

from src.modules.identity.domain.exceptions import InvalidUsernameError

_USERNAME_PATTERN = re.compile(r"[a-z0-9_]{3,30}")


@dataclass(frozen=True, slots=True)
class Username:
    value: str

    def __post_init__(self) -> None:
        if not isinstance(self.value, str):
            raise InvalidUsernameError(
                "Username must contain 3 to 30 ASCII letters, digits, or underscores."
            )

        trimmed = self.value.strip()
        if not trimmed.isascii():
            raise InvalidUsernameError(
                "Username must contain 3 to 30 ASCII letters, digits, or underscores."
            )

        normalized = trimmed.lower()
        if not _USERNAME_PATTERN.fullmatch(normalized):
            raise InvalidUsernameError(
                "Username must contain 3 to 30 ASCII letters, digits, or underscores."
            )

        object.__setattr__(self, "value", normalized)

    def __str__(self) -> str:
        return self.value
