from datetime import datetime
from typing import Self
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator
from pydantic.json_schema import JsonDict
from pydantic_core import PydanticCustomError

from src.modules.user_profiles.domain import (
    MAX_BIO_LENGTH,
    MAX_DISPLAY_NAME_LENGTH,
    UserProfile,
)


def _omit_null_from_schema(schema: JsonDict) -> None:
    """Document an optional, non-nullable field as a plain string.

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
