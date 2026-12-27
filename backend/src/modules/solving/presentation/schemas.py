from datetime import datetime
from typing import Annotated, Self
from uuid import UUID

from pydantic import (
    UUID4,
    BaseModel,
    ConfigDict,
    Field,
    StringConstraints,
    field_validator,
)

from src.core.schema_types import UtcDatetime, omit_null_from_schema, reject_null
from src.modules.solving.application.session_service import SessionOverview
from src.modules.solving.domain import (
    MAX_DURATION_MS,
    MAX_FOLDER_NAME_LENGTH,
    MAX_NOTE_LENGTH,
    MAX_RECONSTRUCTION_LENGTH,
    MAX_SCRAMBLE_LENGTH,
    MAX_SESSION_NAME_LENGTH,
    MAX_STEPS,
    Penalty,
    Puzzle,
    SessionChanges,
    Solve,
    SolveChanges,
)

type SessionName = Annotated[
    str,
    StringConstraints(
        strip_whitespace=True, min_length=1, max_length=MAX_SESSION_NAME_LENGTH
    ),
]
type FolderName = Annotated[
    str,
    StringConstraints(
        strip_whitespace=True, min_length=1, max_length=MAX_FOLDER_NAME_LENGTH
    ),
]
type Scramble = Annotated[
    str,
    StringConstraints(
        strip_whitespace=True, min_length=1, max_length=MAX_SCRAMBLE_LENGTH
    ),
]
type StepEnds = Annotated[
    tuple[Annotated[int, Field(strict=True, ge=0, le=MAX_DURATION_MS)], ...],
    Field(
        min_length=1,
        max_length=MAX_STEPS - 1,
        description=(
            "When each step ended, in order and counted from the start of the "
            "solve. The last step ends with the solve and is left out."
        ),
    ),
]
type Note = Annotated[
    str,
    StringConstraints(strip_whitespace=True, min_length=1, max_length=MAX_NOTE_LENGTH),
]
type Reconstruction = Annotated[
    str,
    StringConstraints(
        strip_whitespace=True, min_length=1, max_length=MAX_RECONSTRUCTION_LENGTH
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
    step_ends_ms: StepEnds | None = None
    note: Note | None = None
    reconstruction: Reconstruction | None = None
    solved_at: UtcDatetime


class ImportedSolveRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    duration_ms: int = Field(
        strict=True,
        ge=0,
        le=MAX_DURATION_MS,
        description="The measured time, without any penalty.",
    )
    penalty: Penalty = Penalty.NONE
    scramble: Scramble | None = None
    step_ends_ms: StepEnds | None = None
    note: Note | None = None
    solved_at: UtcDatetime


class ImportSolvesRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    session_id: UUID
    # A long history comes in several requests, each saved as a whole.
    solves: list[ImportedSolveRequest] = Field(min_length=1, max_length=1_000)


class ImportSolvesResponse(BaseModel):
    added: int = Field(
        description="How many were new. The user already had the others."
    )


class UpdateSolveRequest(BaseModel):
    """Changes only the fields that are sent."""

    # Rejecting unknown fields also tells a client that the measured time, the
    # scramble and the date cannot be edited.
    model_config = ConfigDict(extra="forbid")

    penalty: Penalty | None = Field(
        default=None, json_schema_extra=omit_null_from_schema
    )
    note: Note | None = Field(default=None, description="With null it has none.")
    reconstruction: Reconstruction | None = Field(
        default=None,
        description="The moves of the solution as text. With null it has none.",
    )

    @field_validator("penalty")
    @classmethod
    def _reject_null(cls, value: Penalty | None) -> Penalty:
        return reject_null(value)

    def to_changes(self) -> SolveChanges:
        changes = SolveChanges()
        if self.penalty is not None:
            changes["penalty"] = self.penalty
        if "note" in self.model_fields_set:
            changes["note"] = self.note
        if "reconstruction" in self.model_fields_set:
            changes["reconstruction"] = self.reconstruction
        return changes


class SolveResponse(BaseModel):
    id: UUID
    session_id: UUID
    duration_ms: int = Field(description="The measured time, without any penalty.")
    step_ends_ms: tuple[int, ...] | None
    penalty: Penalty
    scramble: str | None
    note: str | None
    reconstruction: str | None
    solved_at: datetime
    created_at: datetime
    updated_at: datetime

    @classmethod
    def from_solve(cls, solve: Solve) -> Self:
        return cls(
            id=solve.id,
            session_id=solve.session_id,
            duration_ms=solve.duration_ms,
            step_ends_ms=solve.step_ends_ms,
            penalty=solve.penalty,
            scramble=solve.scramble,
            note=solve.note,
            reconstruction=solve.reconstruction,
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


class CreateSolveSessionRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: SessionName
    puzzle: Puzzle = Field(
        default=Puzzle.CUBE_3, description="The session keeps it for good."
    )


class UpdateSolveSessionRequest(BaseModel):
    """Changes only the fields that are sent."""

    model_config = ConfigDict(extra="forbid")

    name: SessionName | None = Field(
        default=None, json_schema_extra=omit_null_from_schema
    )
    folder: FolderName | None = Field(
        default=None, description="With null the session is in no folder."
    )

    @field_validator("name")
    @classmethod
    def _reject_null(cls, value: str | None) -> str:
        return reject_null(value)

    def to_changes(self) -> SessionChanges:
        changes = SessionChanges()
        if self.name is not None:
            changes["name"] = self.name
        if "folder" in self.model_fields_set:
            changes["folder"] = self.folder
        return changes


class MoveFolderRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    folder: FolderName
    to_folder: FolderName | None = Field(
        description=(
            "The new name of the folder. With null its sessions are in no folder."
        )
    )


class SolveSessionResponse(BaseModel):
    id: UUID
    name: str
    folder: str | None
    puzzle: Puzzle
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
            folder=session.folder,
            puzzle=session.puzzle,
            solve_count=summary.solve_count,
            best_ms=summary.best_ms,
            last_solved_at=summary.last_solved_at,
            created_at=session.created_at,
            updated_at=session.updated_at,
        )


class SolveSessionListResponse(BaseModel):
    items: list[SolveSessionResponse]
    pagination: SolvePaginationResponse
