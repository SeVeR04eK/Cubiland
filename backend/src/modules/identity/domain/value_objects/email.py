import re
from dataclasses import dataclass

from src.modules.identity.domain.exceptions import InvalidEmailError

_EMAIL_PATTERN = re.compile(r"[^@\s]+@[^@\s]+\.[^@\s]+")


@dataclass(frozen=True, slots=True)
class Email:
    value: str

    def __post_init__(self) -> None:
        if not isinstance(self.value, str):
            raise InvalidEmailError("Email must be a string.")

        normalized = self.value.strip().casefold()
        if (
            len(normalized) > 254
            or not _EMAIL_PATTERN.fullmatch(normalized)
            or ".." in normalized
        ):
            raise InvalidEmailError("Email address is invalid.")

        object.__setattr__(self, "value", normalized)

    def __str__(self) -> str:
        return self.value
