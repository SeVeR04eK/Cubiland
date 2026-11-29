from dataclasses import dataclass
from uuid import UUID, uuid4

from src.modules.user_profiles.domain.exceptions import InvalidUserProfileIdError


@dataclass(frozen=True, slots=True)
class UserProfileId:
    value: UUID

    def __post_init__(self) -> None:
        if not isinstance(self.value, UUID) or self.value.version != 4:
            raise InvalidUserProfileIdError(
                "UserProfileId must contain a UUID v4 value."
            )

    @classmethod
    def new(cls) -> UserProfileId:
        return cls(uuid4())

    @classmethod
    def parse(cls, value: str) -> UserProfileId:
        try:
            parsed = UUID(value)
        except (AttributeError, TypeError, ValueError) as error:
            raise InvalidUserProfileIdError(
                "UserProfileId must be a valid UUID v4 value."
            ) from error
        return cls(parsed)

    def __str__(self) -> str:
        return str(self.value)
