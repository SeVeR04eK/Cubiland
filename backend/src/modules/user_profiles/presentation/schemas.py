from datetime import datetime
from typing import Any, Literal, Self
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, StrictBool, field_validator
from pydantic.json_schema import JsonDict
from pydantic_core import PydanticCustomError

from src.modules.user_profiles.domain import (
    MAX_BIO_LENGTH,
    MAX_DISPLAY_NAME_LENGTH,
    Inspection,
    StartingPoint,
    StopTrigger,
    TimePenalties,
    TimePrecision,
    UserProfile,
)

# The domain's HOLD_DURATIONS_MS, spelled out for the OpenAPI contract.
type HoldDurationMs = Literal[0, 300, 550]


def _omit_null_from_schema(schema: JsonDict) -> None:
    """Document an optional, non-nullable field without ``null``.

    The field's None default would otherwise put ``null`` (and a null
    default) into the OpenAPI contract, although the API rejects it.
    """
    branches = schema.pop("anyOf", [])
    if isinstance(branches, list):
        for branch in branches:
            if isinstance(branch, dict) and branch.get("type") != "null":
                schema.update(branch)
    schema.pop("default", None)


class UserProfileResponse(BaseModel):
    id: UUID = Field(
        description=(
            "The account's id: the registration response's id and the access "
            "token's subject."
        )
    )
    username: str
    display_name: str
    avatar_media_id: UUID | None
    bio: str | None
    created_at: datetime
    updated_at: datetime

    @classmethod
    def from_profile(cls, profile: UserProfile) -> Self:
        return cls(
            id=profile.user_id.value,
            username=profile.username.value,
            display_name=profile.display_name,
            avatar_media_id=profile.avatar_media_id,
            bio=profile.bio,
            created_at=profile.created_at,
            updated_at=profile.updated_at,
        )


class UpdateUserProfileRequest(BaseModel):
    """A partial profile update: omitted fields keep their stored value."""

    # Unknown fields are rejected rather than ignored: a misspelt field would
    # otherwise "succeed" without changing anything, and fields such as email
    # or avatar_media_id are deliberately not editable here.
    model_config = ConfigDict(extra="forbid")

    # Typed ``str | None`` only so that None can mark an omitted field; null
    # itself is rejected below. Not ``str | SkipJsonSchema[None]``: that makes
    # pydantic apply the length constraints to None and tag errors per union
    # branch ("username.str"), so the schema is corrected separately instead.
    username: str | None = Field(
        default=None,
        min_length=3,
        max_length=30,
        json_schema_extra=_omit_null_from_schema,
    )
    display_name: str | None = Field(
        default=None,
        min_length=1,
        max_length=MAX_DISPLAY_NAME_LENGTH,
        json_schema_extra=_omit_null_from_schema,
    )
    bio: str | None = Field(
        default=None,
        max_length=MAX_BIO_LENGTH,
        description="Send null to clear the bio.",
    )

    @field_validator("username", mode="before")
    @classmethod
    def _trim_username(cls, value: object) -> object:
        # The domain trims a username before checking its 3-30 characters, so
        # the length constraints must see the trimmed value too. Non-strings
        # and null pass through unchanged to the checks that reject them.
        return value.strip() if isinstance(value, str) else value

    @field_validator("username", "display_name")
    @classmethod
    def _reject_null(cls, value: str | None) -> str:
        # Defaults are not validated, so this sees only a null the client sent.
        # Both fields are required on the profile: null cannot mean "clear".
        if value is None:
            raise PydanticCustomError("null_not_allowed", "Field cannot be null.")
        return value


class UserSettingsResponse(BaseModel):
    """All settings: those the user chose, and the defaults of the others."""

    model_config = ConfigDict(from_attributes=True)

    inspection: Inspection
    inspection_alerts: bool
    inspection_countdown: bool
    time_penalties: TimePenalties
    hold_duration_ms: HoldDurationMs
    stop_trigger: StopTrigger
    time_precision: TimePrecision
    auto_save_solves: bool
    starting_point: StartingPoint | None = Field(
        description="Null until the user has answered or skipped the question."
    )


def _setting(description: str) -> Any:
    # None only marks an omitted setting; null itself is rejected below.
    return Field(
        default=None, description=description, json_schema_extra=_omit_null_from_schema
    )


class UpdateUserSettingsRequest(BaseModel):
    """A partial update: omitted settings keep their value."""

    # As for the profile, a misspelt setting must not seem to succeed.
    model_config = ConfigDict(extra="forbid")

    inspection: Inspection | None = _setting(
        "Time to inspect the cube before a solve. 15S follows the WCA rules, "
        "17S is for practice and never gives a penalty."
    )
    inspection_alerts: StrictBool | None = _setting(
        "Alert after 8 and 12 seconds of inspection."
    )
    inspection_countdown: StrictBool | None = _setting(
        "Show the seconds that are left of the inspection."
    )
    time_penalties: TimePenalties | None = _setting(
        "Whether starting late after a 15S inspection sets +2 or DNF, or "
        "penalties are only set by hand."
    )
    hold_duration_ms: HoldDurationMs | None = _setting(
        "How long the timer must be held before releasing it starts a solve."
    )
    stop_trigger: StopTrigger | None = _setting(
        "Which keys stop the timer. A touch always stops it."
    )
    time_precision: TimePrecision | None = _setting(
        "The smallest unit shown. It does not change how times are measured and stored."
    )
    auto_save_solves: StrictBool | None = _setting(
        "Save every solve when it ends, instead of on request."
    )
    starting_point: StartingPoint | None = _setting(
        "How fast the user solves a cube, or SKIPPED if they did not say. It "
        "decides what the app shows them first."
    )

    @field_validator("hold_duration_ms", mode="before")
    @classmethod
    def _reject_boolean(cls, value: object) -> object:
        # Python's False equals 0, so the literal would accept it.
        if isinstance(value, bool):
            raise PydanticCustomError("int_type", "Input should be a valid integer.")
        return value

    @field_validator("*")
    @classmethod
    def _reject_null(cls, value: object) -> object:
        # Defaults are not validated, so this sees only a null the client sent.
        if value is None:
            raise PydanticCustomError("null_not_allowed", "Field cannot be null.")
        return value
