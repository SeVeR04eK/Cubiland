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
)

from src.modules.practice.domain import (
    CASE_ID_PATTERN,
    MAX_ATTEMPT_COUNT,
    MAX_AVERAGE_MS,
    Drill,
    DrillResult,
)


def _to_utc(value: datetime) -> datetime:
    try:
        return value.astimezone(UTC)
    except OverflowError:
        # For example year 1 with a positive offset.
        raise ValueError("The date is out of range.") from None


type UtcDatetime = Annotated[AwareDatetime, AfterValidator(_to_utc)]


class SaveDrillResultRequest(BaseModel):
    # A misspelt field must not be dropped silently.
    model_config = ConfigDict(extra="forbid")

    id: UUID4 = Field(
        description=(
            "Chosen by the client, so that it can repeat the request when it "
            "got no answer. A repeated id returns the result already saved."
        ),
    )
    drill: Drill
    case_id: str | None = Field(
        default=None,
        pattern=CASE_ID_PATTERN,
        description="The practised case, such as pll-t. Only for ONE_ALGORITHM.",
    )
    attempt_count: int = Field(
        strict=True,
        ge=1,
        le=MAX_ATTEMPT_COUNT,
        description="Questions, repetitions, crosses or solves, by drill.",
    )
    success_count: int | None = Field(
        default=None,
        strict=True,
        ge=0,
        le=MAX_ATTEMPT_COUNT,
        description="Right answers, or attempts in one go. Not for ONE_ALGORITHM.",
    )
    average_ms: int | None = Field(
        default=None,
        strict=True,
        ge=0,
        le=MAX_AVERAGE_MS,
        description="The mean time of one attempt. Not for WHITE_CROSS.",
    )
    finished_at: UtcDatetime


class DrillResultResponse(BaseModel):
    id: UUID
    drill: Drill
    case_id: str | None
    attempt_count: int
    success_count: int | None
    average_ms: int | None
    finished_at: datetime
    created_at: datetime

    @classmethod
    def from_result(cls, result: DrillResult) -> Self:
        return cls(
            id=result.id,
            drill=result.drill,
            case_id=result.case_id,
            attempt_count=result.attempt_count,
            success_count=result.success_count,
            average_ms=result.average_ms,
            finished_at=result.finished_at,
            created_at=result.created_at,
        )


class LatestDrillResultsResponse(BaseModel):
    items: list[DrillResultResponse]
