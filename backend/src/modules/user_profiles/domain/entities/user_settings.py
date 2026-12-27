from dataclasses import dataclass, field, replace
from datetime import datetime
from enum import StrEnum
from typing import Final

from src.modules.user_profiles.domain.exceptions import InvalidUserSettingsError
from src.shared.domain import UserId
from src.shared.language import Language

HOLD_DURATIONS_MS: Final = (0, 300, 550)


class Inspection(StrEnum):
    """The time to look at the scrambled cube before a solve."""

    OFF = "OFF"
    # The competition rules, with a penalty for starting too late.
    WCA_15_SECONDS = "15S"
    # Two seconds more for practice, and never a penalty.
    PRACTICE_17_SECONDS = "17S"


class TimePenalties(StrEnum):
    """Whether a late start after a 15S inspection sets the penalty itself."""

    INSPECTION_AND_MANUAL = "INSPECTION_AND_MANUAL"
    MANUAL = "MANUAL"


class StopTrigger(StrEnum):
    """What stops the running timer. A touch always does."""

    ANY_KEY = "ANY_KEY"
    SPACE = "SPACE"


class TimedSteps(StrEnum):
    """The steps of a solve that the timer measures one by one."""

    OFF = "OFF"
    CROSS_F2L_LAST_LAYER = "CROSS_F2L_LL"
    CROSS_F2L_OLL_PLL = "CROSS_F2L_OLL_PLL"


class TimePrecision(StrEnum):
    """The smallest unit shown. Times are always measured in milliseconds."""

    SECONDS = "SECONDS"
    CENTISECONDS = "CENTISECONDS"
    MILLISECONDS = "MILLISECONDS"


class Theme(StrEnum):
    """Whether the pages for reading are light or dark."""

    # As the device or the browser is set.
    DEVICE = "DEVICE"
    LIGHT = "LIGHT"
    DARK = "DARK"


class StartingPoint(StrEnum):
    """How fast the user said that they solve a cube when they were new."""

    CANNOT_SOLVE = "CANNOT_SOLVE"
    ONE_MINUTE = "ONE_MINUTE"
    THIRTY_SECONDS = "THIRTY_SECONDS"
    TWENTY_SECONDS = "TWENTY_SECONDS"
    TWELVE_SECONDS = "TWELVE_SECONDS"
    # They did not want to say, and are not asked again.
    SKIPPED = "SKIPPED"


@dataclass(frozen=True, slots=True, kw_only=True)
class SettingsData:
    """The values a user can choose, with the default of each.

    A default also applies to records stored before its setting existed. The
    defaults keep the timer as it is for visitors, who have no settings.
    """

    inspection: Inspection = Inspection.OFF
    inspection_alerts: bool = True
    inspection_countdown: bool = True
    time_penalties: TimePenalties = TimePenalties.INSPECTION_AND_MANUAL
    hold_duration_ms: int = 300
    stop_trigger: StopTrigger = StopTrigger.ANY_KEY
    timed_steps: TimedSteps = TimedSteps.OFF
    time_precision: TimePrecision = TimePrecision.CENTISECONDS
    auto_save_solves: bool = True
    theme: Theme = Theme.DEVICE
    # None until the app has told it, which it does once there is more than one.
    language: Language | None = None
    # None until the user has answered or skipped the question.
    starting_point: StartingPoint | None = None

    def __post_init__(self) -> None:
        if self.hold_duration_ms not in HOLD_DURATIONS_MS:
            raise InvalidUserSettingsError("The hold duration is not supported.")


@dataclass(frozen=True, slots=True, kw_only=True)
class UserSettings:
    """A user's settings, recorded from the first time they change one."""

    user_id: UserId
    data: SettingsData = field(default_factory=SettingsData)
    created_at: datetime
    updated_at: datetime

    def __post_init__(self) -> None:
        for timestamp in (self.created_at, self.updated_at):
            if timestamp.utcoffset() is None:
                raise InvalidUserSettingsError(
                    "Settings timestamps must be timezone-aware."
                )

    def changed(self, data: SettingsData, at: datetime) -> UserSettings:
        """Return the settings with ``data``; the same values change nothing."""
        if data == self.data:
            return self
        # A server clock that was set back must not move updated_at backwards.
        return replace(self, data=data, updated_at=max(at, self.updated_at))
