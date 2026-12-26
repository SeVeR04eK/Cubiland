from datetime import datetime
from typing import Self
from uuid import UUID

from pydantic import UUID4, BaseModel, ConfigDict, Field

from src.core.schema_types import UtcDatetime
from src.modules.algorithms.domain import (
    MAX_DURATION_MS,
    MAX_MOVES_LENGTH,
    MOVES_PATTERN,
    AlgorithmAttempt,
    CaseAttempts,
    CaseMark,
    CaseRecord,
    ChosenAlgorithm,
    Mark,
    RecentAverage,
)


class SaveAttemptRequest(BaseModel):
    # A misspelt field must not be dropped silently.
    model_config = ConfigDict(extra="forbid")

    id: UUID4 = Field(
        description=(
            "Chosen by the client, so that it can repeat the request when it "
            "got no answer. A repeated id returns the attempt already saved."
        ),
    )
    duration_ms: int = Field(strict=True, ge=0, le=MAX_DURATION_MS)
    performed_at: UtcDatetime


class AttemptResponse(BaseModel):
    id: UUID
    case_id: str
    duration_ms: int
    performed_at: datetime
    created_at: datetime

    @classmethod
    def from_attempt(cls, attempt: AlgorithmAttempt) -> Self:
        return cls(
            id=attempt.id,
            case_id=attempt.case_id,
            duration_ms=attempt.duration_ms,
            performed_at=attempt.performed_at,
            created_at=attempt.created_at,
        )


class CaseAttemptsResponse(BaseModel):
    items: list[AttemptResponse]
    attempt_count: int = Field(description="All attempts, not only those in items.")
    best_ms: int | None = Field(
        description="The best time of all attempts, or null if there are none."
    )

    @classmethod
    def from_attempts(cls, attempts: CaseAttempts) -> Self:
        record = attempts.record
        return cls(
            items=[
                AttemptResponse.from_attempt(attempt) for attempt in attempts.latest
            ],
            attempt_count=record.attempt_count if record is not None else 0,
            best_ms=record.best_ms if record is not None else None,
        )


class BestTimeResponse(BaseModel):
    case_id: str
    best_ms: int
    attempt_count: int

    @classmethod
    def from_record(cls, record: CaseRecord) -> Self:
        return cls(
            case_id=record.case_id,
            best_ms=record.best_ms,
            attempt_count=record.attempt_count,
        )


class BestTimesResponse(BaseModel):
    items: list[BestTimeResponse]


class SlowCaseResponse(BaseModel):
    case_id: str
    average_ms: int = Field(description="Mean time of the newest five attempts.")

    @classmethod
    def from_average(cls, average: RecentAverage) -> Self:
        return cls(case_id=average.case_id, average_ms=average.average_ms)


class SlowestCasesResponse(BaseModel):
    items: list[SlowCaseResponse]


class SetMarkRequest(BaseModel):
    # A misspelt field must not be dropped silently.
    model_config = ConfigDict(extra="forbid")

    mark: Mark


class CaseMarkResponse(BaseModel):
    case_id: str
    mark: Mark

    @classmethod
    def from_mark(cls, mark: CaseMark) -> Self:
        return cls(case_id=mark.case_id, mark=mark.mark)


class CaseMarksResponse(BaseModel):
    items: list[CaseMarkResponse]


class ChooseAlgorithmRequest(BaseModel):
    # A misspelt field must not be dropped silently.
    model_config = ConfigDict(extra="forbid")

    moves: str = Field(
        max_length=MAX_MOVES_LENGTH,
        pattern=MOVES_PATTERN,
        examples=["R2 U R2 U' R2 U' D R2 U' R2 U R2 D'"],
    )


class ChosenAlgorithmResponse(BaseModel):
    case_id: str
    moves: str

    @classmethod
    def from_choice(cls, chosen: ChosenAlgorithm) -> Self:
        return cls(case_id=chosen.case_id, moves=chosen.moves)


class ChosenAlgorithmsResponse(BaseModel):
    items: list[ChosenAlgorithmResponse]
