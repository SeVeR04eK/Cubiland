import asyncio
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from dataclasses import fields, replace
from datetime import UTC, datetime, timedelta
from typing import get_args

import pytest

from src.modules.user_profiles.application.settings_service import (
    SettingsChanges,
    UserSettingsService,
)
from src.modules.user_profiles.domain import (
    HOLD_DURATIONS_MS,
    Inspection,
    InvalidUserSettingsError,
    SettingsData,
    StopTrigger,
    Theme,
    TimedSteps,
    TimePenalties,
    TimePrecision,
    UserSettings,
)
from src.modules.user_profiles.infrastructure.models import UserSettingsModel
from src.modules.user_profiles.infrastructure.repositories import (
    SqlAlchemyUserSettingsRepository,
)
from src.modules.user_profiles.presentation.schemas import (
    HoldDurationMs,
    UpdateUserSettingsRequest,
    UserSettingsResponse,
)
from src.shared.domain import UserId

OWNER = UserId.new()
CREATED_AT = datetime(2026, 1, 1, tzinfo=UTC)


class RecordingSettings:
    def __init__(self, stored: UserSettings | None = None) -> None:
        self.stored = stored
        self.updates = 0

    async def get(self, _user_id: UserId) -> UserSettings | None:
        return self.stored

    async def get_or_add_for_update(self, settings: UserSettings) -> UserSettings:
        self.stored = self.stored or settings
        return self.stored

    async def update(self, settings: UserSettings) -> None:
        self.stored = settings
        self.updates += 1


class RecordingUnitOfWork:
    def __init__(self, settings: RecordingSettings) -> None:
        self.settings = settings
        self.committed = 0

    @asynccontextmanager
    async def transaction(self) -> AsyncIterator[RecordingUnitOfWork]:
        yield self
        self.committed += 1


def _settings(data: SettingsData | None = None) -> UserSettings:
    return UserSettings(
        user_id=OWNER,
        data=data or SettingsData(),
        created_at=CREATED_AT,
        updated_at=CREATED_AT,
    )


def test_defaults_keep_the_timer_as_it_is_without_settings() -> None:
    assert SettingsData() == SettingsData(
        inspection=Inspection.OFF,
        inspection_alerts=True,
        inspection_countdown=True,
        time_penalties=TimePenalties.INSPECTION_AND_MANUAL,
        hold_duration_ms=300,
        stop_trigger=StopTrigger.ANY_KEY,
        timed_steps=TimedSteps.OFF,
        time_precision=TimePrecision.CENTISECONDS,
        auto_save_solves=True,
        theme=Theme.DEVICE,
        language=None,
        starting_point=None,
    )


@pytest.mark.parametrize("duration", [-1, 1, 299, 1000])
def test_unsupported_hold_duration_is_rejected(duration: int) -> None:
    with pytest.raises(InvalidUserSettingsError):
        SettingsData(hold_duration_ms=duration)


def test_naive_timestamps_are_rejected() -> None:
    with pytest.raises(InvalidUserSettingsError):
        replace(_settings(), updated_at=datetime(2026, 1, 1))


def test_change_moves_updated_at_forward_only() -> None:
    data = SettingsData(hold_duration_ms=550)
    later = CREATED_AT + timedelta(days=1)

    assert _settings().changed(data, later).updated_at == later
    assert _settings().changed(data, CREATED_AT - timedelta(days=1)) == _settings(data)
    assert _settings(data).changed(data, later) == _settings(data)


def test_service_returns_defaults_without_storing_them() -> None:
    settings = RecordingSettings()
    work = RecordingUnitOfWork(settings)
    service = UserSettingsService(work)

    assert asyncio.run(service.get_settings(OWNER)) == SettingsData()
    assert asyncio.run(service.update_settings(OWNER, SettingsChanges())) == (
        SettingsData()
    )
    assert settings.stored is None
    assert work.committed == 0


def test_service_changes_only_the_supplied_settings() -> None:
    # False and 0 are choices, not missing values.
    settings = RecordingSettings(_settings(SettingsData(inspection=Inspection("15S"))))
    work = RecordingUnitOfWork(settings)

    changed = asyncio.run(
        UserSettingsService(work).update_settings(
            OWNER, SettingsChanges(auto_save_solves=False, hold_duration_ms=0)
        )
    )

    assert changed == SettingsData(
        inspection=Inspection.WCA_15_SECONDS,
        auto_save_solves=False,
        hold_duration_ms=0,
    )
    assert settings.stored is not None
    assert settings.stored.data == changed
    assert settings.stored.created_at == CREATED_AT < settings.stored.updated_at
    assert work.committed == 1


def test_service_does_not_rewrite_unchanged_settings() -> None:
    settings = RecordingSettings(_settings())

    asyncio.run(
        UserSettingsService(RecordingUnitOfWork(settings)).update_settings(
            OWNER, SettingsChanges(hold_duration_ms=300)
        )
    )

    assert settings.stored == _settings()
    assert settings.updates == 0


def test_every_layer_has_the_same_settings() -> None:
    names = {field.name for field in fields(SettingsData)}

    assert {field.name for field in fields(SettingsChanges)} == names
    assert set(UpdateUserSettingsRequest.model_fields) == names
    assert set(UserSettingsResponse.model_fields) == names
    assert get_args(HoldDurationMs.__value__) == HOLD_DURATIONS_MS


class _OneRowSession:
    def __init__(self, model: UserSettingsModel) -> None:
        self.model = model

    async def get(self, _model_class: object, _key: object) -> UserSettingsModel:
        return self.model


def test_older_record_gets_the_defaults_of_settings_it_lacks() -> None:
    model = UserSettingsModel(
        user_id=OWNER.value,
        # A setting that no longer exists is ignored.
        settings_data={"inspection": "17S", "removed_setting": 1},
        created_at=CREATED_AT,
        updated_at=CREATED_AT,
    )
    repository = SqlAlchemyUserSettingsRepository(_OneRowSession(model))

    settings = asyncio.run(repository.get(OWNER))

    assert settings == _settings(SettingsData(inspection=Inspection("17S")))
