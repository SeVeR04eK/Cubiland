from datetime import UTC, datetime
from typing import Annotated, Self
from uuid import UUID

from pydantic import (
    UUID4,
    AfterValidator,
    AwareDatetime,
    BaseModel,
    ConfigDict,
    Field,
    StringConstraints,
)
from pydantic.json_schema import JsonDict

from src.modules.solving.application.session_service import SessionOverview
from src.modules.solving.domain import (
    MAX_DURATION_MS,
    MAX_SCRAMBLE_LENGTH,
    MAX_SESSION_NAME_LENGTH,
    MAX_SOLVING_METHOD_LENGTH,
    Penalty,
    Solve,
)


def _to_utc(value: datetime) -> datetime:
    try:
        return value.astimezone(UTC)
    except OverflowError:
        # For example year 1 with a positive offset.
        raise ValueError("The date is out of range.") from None


type UtcDatetime = Annotated[AwareDatetime, AfterValidator(_to_utc)]
type SessionName = Annotated[
    str,
    StringConstraints(
        strip_whitespace=True, min_length=1, max_length=MAX_SESSION_NAME_LENGTH
    ),
]
type Scramble = Annotated[
    str,
    StringConstraints(
        strip_whitespace=True, min_length=1, max_length=MAX_SCRAMBLE_LENGTH
    ),
]
type SolvingMethod = Annotated[
    str,
    StringConstraints(
        strip_whitespace=True, min_length=1, max_length=MAX_SOLVING_METHOD_LENGTH
    ),
]


def _omit_default_from_schema(schema: JsonDict) -> None:
    schema.pop("default", None)


class CreateSolveRequest(BaseModel):
    # A misspelt field must not be dropped silently: the solve would be saved
    # without its penalty or scramble.
    model_config = ConfigDict(extra="forbid")

    id: UUID4 | None = Field(
        default=None,
        description=(
            "Chosen by the client, so that it can repeat the request when it "
            "got no answer. A repeated id returns the solve already saved."
        ),
    )
    session_id: UUID | None = Field(
        default=None, description="Defaults to the user's oldest session."
    )
    duration_ms: int = Field(
        strict=True,
        ge=0,
        le=MAX_DURATION_MS,
        description="The measured time, without any penalty.",
    )
    penalty: Penalty = Penalty.NONE
    scramble: Scramble | None = None
    solving_method: SolvingMethod | None = None
    solved_at: UtcDatetime


class UpdateSolveRequest(BaseModel):
    """A partial update: omitted fields keep their stored value."""

    # Rejecting unknown fields also tells a client that the measured time, the
    # scramble and the date cannot be edited.
    model_config = ConfigDict(extra="forbid")

    # The default only makes the field optional. The router passes on the
    # fields that were sent, so it is never applied and not documented.
    penalty: Penalty = Field(
        default=Penalty.NONE, json_schema_extra=_omit_default_from_schema
    )
    solving_method: SolvingMethod | None = Field(
        default=None,
        description="Send null to clear it.",
        json_schema_extra=_omit_default_from_schema,
    )


class SolveResponse(BaseModel):
    id: UUID
    session_id: UUID
    duration_ms: int = Field(description="The measured time, without any penalty.")
    penalty: Penalty
    scramble: str | None
    solving_method: str | None
    solved_at: datetime
    created_at: datetime
    updated_at: datetime

    @classmethod
    def from_solve(cls, solve: Solve) -> Self:
        return cls(
            id=solve.id,
            session_id=solve.session_id,
            duration_ms=solve.duration_ms,
            penalty=solve.penalty,
            scramble=solve.scramble,
            solving_method=solve.solving_method,
            solved_at=solve.solved_at,
            created_at=solve.created_at,
            updated_at=solve.updated_at,
        )


class SolvePaginationResponse(BaseModel):
    limit: int
    offset: int
    total: int


class SolveListResponse(BaseModel):
    items: list[SolveResponse]
    pagination: SolvePaginationResponse


class SolveSessionRequest(BaseModel):
    """Creates or renames a session."""

    model_config = ConfigDict(extra="forbid")

    name: SessionName


class SolveSessionResponse(BaseModel):
    id: UUID
    name: str
    solve_count: int
    created_at: datetime
    updated_at: datetime

    @classmethod
    def from_overview(cls, overview: SessionOverview) -> Self:
        session = overview.session
        return cls(
            id=session.id,
            name=session.name,
            solve_count=overview.solve_count,
            created_at=session.created_at,
            updated_at=session.updated_at,
        )


class SolveSessionListResponse(BaseModel):
    items: list[SolveSessionResponse]
    pagination: SolvePaginationResponse
