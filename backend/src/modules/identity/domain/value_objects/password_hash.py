from dataclasses import dataclass, field

from src.modules.identity.domain.exceptions import InvalidPasswordHashError


@dataclass(frozen=True, slots=True)
class PasswordHash:
    value: str = field(repr=False)

    def __post_init__(self) -> None:
        if not isinstance(self.value, str) or not self.value.strip():
            raise InvalidPasswordHashError("PasswordHash must be a non-empty string.")
