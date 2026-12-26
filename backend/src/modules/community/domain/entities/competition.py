from collections.abc import MutableSequence
from dataclasses import dataclass, replace
from datetime import date, datetime
from random import Random

from src.modules.community.domain.entities.standing import FASTEST_COUNTED_MS
from src.modules.solving.domain import PLUS_TWO_MS, Penalty
from src.modules.statistics.domain import Metric, Result, result_of
from src.shared.domain import UserId

COMPETITION_SOLVES = 5
FIRST_COMPETITION = date(2026, 12, 21)


class InvalidCompetitionSolveError(ValueError):
    """Raised for a solve that a competition cannot take."""


@dataclass(frozen=True, slots=True, kw_only=True)
class Pieces:
    """Where the pieces of one kind are, and how each of them is turned."""

    pieces: tuple[int, ...]
    orientation: tuple[int, ...]


@dataclass(frozen=True, slots=True, kw_only=True)
class CubeState:
    """A 3x3x3 to be scrambled to, without the moves that lead there.

    The numbers follow no order of the places: every order gives each state the
    same chance. Who reads them chooses one.
    """

    corners: Pieces
    edges: Pieces


def draw_cube(random: Random) -> CubeState:
    """Draw any state that turning a solved cube can reach, each as likely."""
    corners, edges = list(range(8)), list(range(12))
    random.shuffle(corners)
    random.shuffle(edges)
    if _is_odd(corners) != _is_odd(edges):
        # A turn swaps corners and edges alike, so both are even or both odd.
        edges[0], edges[1] = edges[1], edges[0]
    return CubeState(
        corners=Pieces(
            pieces=tuple(corners), orientation=_orientation(random, len(corners), 3)
        ),
        edges=Pieces(
            pieces=tuple(edges), orientation=_orientation(random, len(edges), 2)
        ),
    )


def _is_odd(permutation: MutableSequence[int]) -> bool:
    count = len(permutation)
    return bool(
        sum(
            permutation[first] > permutation[second]
            for first in range(count)
            for second in range(first + 1, count)
        )
        % 2
    )


def _orientation(random: Random, count: int, turns: int) -> tuple[int, ...]:
    """The last piece follows from the others: together they are never turned."""
    drawn = [random.randrange(turns) for _ in range(count - 1)]
    return (*drawn, -sum(drawn) % turns)


@dataclass(frozen=True, slots=True, kw_only=True)
class Competition:
    """The cubes of one week, which are the same for everyone."""

    week: date
    cubes: tuple[CubeState, ...]


def draw_competition(week: date, random: Random) -> Competition:
    return Competition(
        week=week, cubes=tuple(draw_cube(random) for _ in range(COMPETITION_SOLVES))
    )


@dataclass(frozen=True, slots=True, kw_only=True)
class CompetitionSolve:
    # The measured time, without the penalty.
    duration_ms: int
    penalty: Penalty

    def __post_init__(self) -> None:
        if self.duration_ms < FASTEST_COUNTED_MS:
            raise InvalidCompetitionSolveError("Nobody has ever been that fast.")

    @property
    def result_ms(self) -> int | None:
        """None for a DNF."""
        if self.penalty is Penalty.DNF:
            return None
        plus_two = PLUS_TWO_MS if self.penalty is Penalty.PLUS_TWO else 0
        return self.duration_ms + plus_two


@dataclass(frozen=True, slots=True, kw_only=True)
class CompetitionEntry:
    """What a user has solved in the competition of a week, in order."""

    user_id: UserId
    week: date
    solves: tuple[CompetitionSolve, ...] = ()
    # When the last solve was saved.
    finished_at: datetime | None = None

    @property
    def average(self) -> Result | None:
        """Without the best and the worst. None before all solves are there."""
        times = [solve.result_ms for solve in self.solves]
        return result_of(Metric.AO5, times) if self.finished_at else None

    @property
    def best_ms(self) -> int | None:
        """None without a solve that is not a DNF."""
        times = (solve.result_ms for solve in self.solves)
        return min((time for time in times if time is not None), default=None)

    def with_solve(self, solve: CompetitionSolve, now: datetime) -> CompetitionEntry:
        if self.finished_at is not None:
            raise InvalidCompetitionSolveError("All solves are there already.")
        solves = (*self.solves, solve)
        is_finished = len(solves) == COMPETITION_SOLVES
        return replace(self, solves=solves, finished_at=now if is_finished else None)


@dataclass(frozen=True, slots=True, kw_only=True)
class PlacedEntry:
    # Those with the same average and best time share a place.
    place: int
    entry: CompetitionEntry
