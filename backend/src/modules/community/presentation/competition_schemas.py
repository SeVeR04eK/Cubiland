from datetime import date, datetime
from typing import Self

from pydantic import BaseModel, ConfigDict, Field

from src.modules.community.application.competition_service import (
    CompetitionResults,
    OwnCompetition,
    PlacedPerson,
)
from src.modules.community.domain import (
    COMPETITION_SOLVES,
    FASTEST_COUNTED_MS,
    FIRST_COMPETITION,
    CompetitionEntry,
    CompetitionSolve,
)
from src.modules.community.presentation.schemas import PersonResponse
from src.modules.solving.domain import MAX_DURATION_MS, Penalty
from src.shared.domain import end_of, start_of

_AVERAGE = Field(description="Null for a DNF, and before the last solve.")
_BEST = Field(description="Null without a solve that is not a DNF.")


class CompetitionSolveResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    duration_ms: int = Field(description="The measured time, without any penalty.")
    penalty: Penalty


def _solves(entry: CompetitionEntry) -> list[CompetitionSolveResponse]:
    return [CompetitionSolveResponse.model_validate(solve) for solve in entry.solves]


def _average_ms(entry: CompetitionEntry) -> int | None:
    return entry.average.time_ms if entry.average else None


class CompetitionResultResponse(BaseModel):
    place: int = Field(
        description="Users with the same average and best time share a place."
    )
    average_ms: int | None = _AVERAGE
    best_ms: int | None = _BEST
    solves: list[CompetitionSolveResponse]
    person: PersonResponse

    @classmethod
    def from_placed(cls, placed: PlacedPerson) -> Self:
        entry = placed.result.entry
        return cls(
            place=placed.result.place,
            average_ms=_average_ms(entry),
            best_ms=entry.best_ms,
            solves=_solves(entry),
            person=PersonResponse.from_profile(placed.person),
        )


class CompetitionResultsResponse(BaseModel):
    week: date = Field(description="The Monday that it begins with.")
    starts_at: datetime
    ends_at: datetime
    is_running: bool
    is_first: bool = Field(description="Whether there is no competition before it.")
    items: list[CompetitionResultResponse]

    @classmethod
    def from_results(cls, results: CompetitionResults) -> Self:
        return cls(
            week=results.week,
            starts_at=start_of(results.week),
            ends_at=end_of(results.week),
            is_running=results.is_running,
            is_first=results.week == FIRST_COMPETITION,
            items=[
                CompetitionResultResponse.from_placed(placed)
                for placed in results.results
            ],
        )


class PiecesResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    pieces: list[int]
    orientation: list[int]


class CubeResponse(BaseModel):
    """The state to scramble a cube to."""

    model_config = ConfigDict(from_attributes=True)

    corners: PiecesResponse
    edges: PiecesResponse


class OwnCompetitionResponse(BaseModel):
    week: date
    ends_at: datetime
    solves: list[CompetitionSolveResponse]
    next_cube: CubeResponse | None = Field(
        description="The cube to solve now. Null once all are solved."
    )
    average_ms: int | None = _AVERAGE
    best_ms: int | None = _BEST
    is_visible: bool = Field(
        description="Only users with a visible profile get a place."
    )
    place: int | None

    @classmethod
    def from_own(cls, own: OwnCompetition) -> Self:
        entry = own.entry
        return cls(
            week=entry.week,
            ends_at=end_of(entry.week),
            solves=_solves(entry),
            next_cube=CubeResponse.model_validate(own.next_cube)
            if own.next_cube
            else None,
            average_ms=_average_ms(entry),
            best_ms=entry.best_ms,
            is_visible=own.is_visible,
            place=own.place,
        )


class CompetitionSolveRequest(BaseModel):
    # A misspelt field must not be dropped silently.
    model_config = ConfigDict(extra="forbid")

    week: date = Field(description="The one that the cube belongs to.")
    number: int = Field(strict=True, ge=1, le=COMPETITION_SOLVES)
    duration_ms: int = Field(
        strict=True,
        ge=FASTEST_COUNTED_MS,
        le=MAX_DURATION_MS,
        description="The measured time, without any penalty.",
    )
    penalty: Penalty = Penalty.NONE

    def to_solve(self) -> CompetitionSolve:
        return CompetitionSolve(duration_ms=self.duration_ms, penalty=self.penalty)
