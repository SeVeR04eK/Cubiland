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

from src.modules.solving.application.session_service import SessionOverview
from src.modules.solving.domain import (
    MAX_DURATION_MS,
    MAX_SCRAMBLE_LENGTH,
    MAX_SESSION_NAME_LENGTH,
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
    solved_at: UtcDatetime


class UpdateSolveRequest(BaseModel):
    """Corrects the penalty, the only part of a solve that can change."""

    # Rejecting unknown fields also tells a client that the measured time, the
    # scramble and the date cannot be edited.
    model_config = ConfigDict(extra="forbid")

    penalty: Penalty


class SolveResponse(BaseModel):
    id: UUID
    session_id: UUID
    duration_ms: int = Field(description="The measured time, without any penalty.")
    penalty: Penalty
    scramble: str | None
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
    best_ms: int | None = Field(
        description="With the penalty; null without a solve that is not a DNF."
    )
    last_solved_at: datetime | None
    created_at: datetime
    updated_at: datetime

    @classmethod
    def from_overview(cls, overview: SessionOverview) -> Self:
        session, summary = overview.session, overview.summary
        return cls(
            id=session.id,
            name=session.name,
            solve_count=summary.solve_count,
            best_ms=summary.best_ms,
            last_solved_at=summary.last_solved_at,
            created_at=session.created_at,
            updated_at=session.updated_at,
        )


class SolveSessionListResponse(BaseModel):
    items: list[SolveSessionResponse]
    pagination: SolvePaginationResponse
