import datetime as dt
from typing import Annotated, Self

from pydantic import AfterValidator, BaseModel, ConfigDict, Field

from src.core.schema_types import TimeZoneName
from src.modules.reminders.domain import LessonReminder, ReminderSchedule

type Weekday = Annotated[int, Field(ge=1, le=7)]


def _without_seconds(value: dt.time) -> dt.time:
    if value.tzinfo is not None or value != dt.time(value.hour, value.minute):
        raise ValueError("Must be hours and minutes, such as 18:30.")
    return value


class LessonReminderRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    weekdays: set[Weekday] = Field(
        min_length=1,
        description="From 1 for Monday to 7 for Sunday.",
        examples=[[1, 4]],
    )
    time: Annotated[dt.time, AfterValidator(_without_seconds)] = Field(
        description="In the time zone of the user.", examples=["18:30"]
    )
    time_zone: TimeZoneName = Field(examples=["Europe/London"])

    def to_schedule(self) -> ReminderSchedule:
        return ReminderSchedule.of(self.weekdays, self.time, self.time_zone)


class ReminderScheduleResponse(BaseModel):
    weekdays: list[int]
    time: str = Field(examples=["18:30"])
    time_zone: str


class LessonReminderResponse(BaseModel):
    # Null while the reminders are off.
    reminder: ReminderScheduleResponse | None

    @classmethod
    def from_reminder(cls, reminder: LessonReminder | None) -> Self:
        if reminder is None:
            return cls(reminder=None)
        schedule = reminder.schedule
        return cls(
            reminder=ReminderScheduleResponse(
                weekdays=sorted(schedule.weekdays),
                time=f"{schedule.at:%H:%M}",
                time_zone=schedule.time_zone,
            )
        )
