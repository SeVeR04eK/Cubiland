from dataclasses import asdict, dataclass, replace
from datetime import UTC, datetime

from src.modules.user_profiles.application.unit_of_work import UserProfilesUnitOfWork
from src.modules.user_profiles.domain import (
    Inspection,
    SettingsData,
    StartingPoint,
    StopTrigger,
    Theme,
    TimedSteps,
    TimePenalties,
    TimePrecision,
    UserSettings,
)
from src.shared.domain import UserId
from src.shared.language import Language


@dataclass(frozen=True, slots=True, kw_only=True)
class SettingsChanges:
    """The settings a partial update supplies.

    ``None`` keeps the current value. It cannot be mistaken for a choice: only
    the language and the starting point can have no value, and nobody can choose
    that.
    """

    inspection: Inspection | None = None
    inspection_alerts: bool | None = None
    inspection_countdown: bool | None = None
    time_penalties: TimePenalties | None = None
    hold_duration_ms: int | None = None
    stop_trigger: StopTrigger | None = None
    timed_steps: TimedSteps | None = None
    time_precision: TimePrecision | None = None
    auto_save_solves: bool | None = None
    theme: Theme | None = None
    language: Language | None = None
    starting_point: StartingPoint | None = None

    def apply_to(self, data: SettingsData) -> SettingsData:
        supplied = {
            name: value for name, value in asdict(self).items() if value is not None
        }
        return replace(data, **supplied)


class UserSettingsService:
    """Use cases for the authenticated user's own settings.

    Callers pass the ``UserId`` they authenticated, and nothing else selects
    whose settings are read or changed, so a user can reach only their own.
    """

    def __init__(self, unit_of_work: UserProfilesUnitOfWork) -> None:
        self._unit_of_work = unit_of_work

    async def get_settings(self, user_id: UserId) -> SettingsData:
        """Return the user's settings, or the defaults if none are stored."""
        settings = await self._unit_of_work.settings.get(user_id)
        return settings.data if settings is not None else SettingsData()

    async def update_settings(
        self, user_id: UserId, changes: SettingsChanges
    ) -> SettingsData:
        """Apply ``changes`` and return all settings.

        Raises ``InvalidUserSettingsError`` for a value the domain rejects, and
        then stores nothing.
        """
        if changes == SettingsChanges():
            # Nothing was chosen, so there is nothing to record.
            return await self.get_settings(user_id)
        now = datetime.now(UTC)
        async with self._unit_of_work.transaction() as work:
            # Locked, so that each of several concurrent updates starts from
            # what the previous one committed and keeps its changes.
            settings = await work.settings.get_or_add_for_update(
                UserSettings(user_id=user_id, created_at=now, updated_at=now)
            )
            changed = settings.changed(changes.apply_to(settings.data), now)
            if changed is not settings:
                await work.settings.update(changed)
        return changed.data
