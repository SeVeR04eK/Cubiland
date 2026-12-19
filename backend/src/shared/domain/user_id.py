from dataclasses import dataclass
from uuid import UUID, uuid4

from src.shared.domain.exceptions import InvalidUserIdError


@dataclass(frozen=True, slots=True)
class UserId:
    """Identifier of a Cubiland account.

    Identity issues it when an account is created; every other module refers
    to the account owning its data only through this value. It lives in the
    shared kernel so those modules don't depend on Identity's domain package.
    """

    value: UUID

    def __post_init__(self) -> None:
        if not isinstance(self.value, UUID) or self.value.version != 4:
            raise InvalidUserIdError("UserId must contain a UUID v4 value.")

    @classmethod
    def new(cls) -> UserId:
        return cls(uuid4())

    @classmethod
    def parse(cls, value: str) -> UserId:
        try:
            parsed = UUID(value)
        except (AttributeError, TypeError, ValueError) as error:
            raise InvalidUserIdError("UserId must be a valid UUID v4 value.") from error
        return cls(parsed)

    def __str__(self) -> str:
        return str(self.value)
