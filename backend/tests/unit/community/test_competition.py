from datetime import UTC, date, datetime
from random import Random

import pytest

from src.modules.community.domain import (
    CompetitionEntry,
    CompetitionSolve,
    InvalidCompetitionSolveError,
    draw_competition,
    draw_cube,
)
from src.modules.solving.domain import Penalty
from src.modules.statistics.domain import Result
from src.shared.domain import UserId

WEEK = date(2026, 12, 21)
NOW = datetime(2026, 12, 26, 12, tzinfo=UTC)
ENTRY = CompetitionEntry(user_id=UserId.new(), week=WEEK)


def _is_odd(pieces: tuple[int, ...]) -> bool:
    """Counted by its cycles, and not as the code does it."""
    seen: set[int] = set()
    swaps = 0
    for start in range(len(pieces)):
        place = pieces[start]
        while place != start and start not in seen:
            seen.add(place)
            swaps += 1
            place = pieces[place]
        seen.add(start)
    return swaps % 2 == 1


def test_every_cube_can_be_solved() -> None:
    random = Random(1)
    for _ in range(500):
        cube = draw_cube(random)
        assert sorted(cube.corners.pieces) == list(range(8))
        assert sorted(cube.edges.pieces) == list(range(12))
        assert _is_odd(cube.corners.pieces) == _is_odd(cube.edges.pieces)
        assert set(cube.corners.orientation) <= {0, 1, 2}
        assert sum(cube.corners.orientation) % 3 == 0
        assert set(cube.edges.orientation) <= {0, 1}
        assert sum(cube.edges.orientation) % 2 == 0


def test_every_piece_gets_everywhere() -> None:
    random = Random(1)
    cubes = [draw_cube(random) for _ in range(500)]
    assert {cube.corners.pieces[0] for cube in cubes} == set(range(8))
    assert {cube.edges.pieces[0] for cube in cubes} == set(range(12))
    assert {cube.corners.orientation[-1] for cube in cubes} == {0, 1, 2}
    assert {cube.edges.orientation[-1] for cube in cubes} == {0, 1}


def test_a_competition_has_five_different_cubes() -> None:
    assert len(set(draw_competition(WEEK, Random(1)).cubes)) == 5


def _entry(*results: int | tuple[int, Penalty]) -> CompetitionEntry:
    entry = ENTRY
    for result in results:
        duration_ms, penalty = (
            result if isinstance(result, tuple) else (result, Penalty.NONE)
        )
        solve = CompetitionSolve(duration_ms=duration_ms, penalty=penalty)
        entry = entry.with_solve(solve, NOW)
    return entry


def test_the_average_leaves_out_the_best_and_the_worst() -> None:
    entry = _entry(10_000, 30_000, 12_000, 14_000, (14_000, Penalty.PLUS_TWO))
    assert entry.average == Result(time_ms=14_000)
    assert entry.best_ms == 10_000
    assert entry.finished_at == NOW


def test_one_dnf_is_left_out_as_the_worst() -> None:
    entry = _entry((9_000, Penalty.DNF), 12_000, 13_000, 14_000, 15_000)
    assert entry.average == Result(time_ms=14_000)
    assert entry.best_ms == 12_000


def test_two_dnfs_make_a_dnf() -> None:
    dnf = (9_000, Penalty.DNF)
    entry = _entry(dnf, dnf, 13_000, 14_000, 15_000)
    assert entry.average == Result(time_ms=None)
    assert entry.best_ms == 13_000


def test_there_is_no_average_before_the_last_solve() -> None:
    entry = _entry(10_000, 11_000, 12_000, 13_000)
    assert entry.average is None
    assert entry.finished_at is None


def test_there_is_no_sixth_solve() -> None:
    entry = _entry(10_000, 11_000, 12_000, 13_000, 14_000)
    with pytest.raises(InvalidCompetitionSolveError):
        entry.with_solve(entry.solves[0], NOW)


def test_an_impossible_time_is_no_solve() -> None:
    with pytest.raises(InvalidCompetitionSolveError):
        CompetitionSolve(duration_ms=2_499, penalty=Penalty.NONE)
