from dataclasses import dataclass

from src.modules.identity.domain.exceptions import InvalidUserStateError

DEVICE_NAME_MAX_LENGTH = 40


@dataclass(frozen=True, slots=True)
class Device:
    """What a user signed in with, as far as the browser says it.

    Only these two names are kept, because they are enough to recognize a
    device. ``None`` means unknown.
    """

    browser: str | None = None
    system: str | None = None

    def __post_init__(self) -> None:
        for name in (self.browser, self.system):
            if name is not None and not 0 < len(name) <= DEVICE_NAME_MAX_LENGTH:
                raise InvalidUserStateError("The name of a device is invalid.")
