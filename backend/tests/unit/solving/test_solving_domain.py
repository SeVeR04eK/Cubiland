from datetime import UTC, datetime, timedelta
from typing import Any
from uuid import UUID, uuid4

import pytest

from src.modules.solving.domain import (
    MAX_DURATION_MS,
    MAX_NOTE_LENGTH,
    MAX_RECONSTRUCTION_LENGTH,
    MAX_SCRAMBLE_LENGTH,
    MAX_SESSION_NAME_LENGTH,
    InvalidSolveError,
    InvalidSolveSessionError,
    Penalty,
    Solve,
    SolveSession,
)
from src.shared.domain import UserId

NOW = datetime(2026, 12, 22, 12, tzinfo=UTC)
LATER = NOW + timedelta(minutes=1)


def _solve(**changes: Any) -> Solve:
    values: dict[str, Any] = {
        "id": uuid4(),
        "user_id": UserId.new(),
        "session_id": uuid4(),
        "duration_ms": 12_500,
        "penalty": Penalty.NONE,
        "scramble": "R U R' U'",
        "solved_at": NOW,
        "created_at": NOW,
        "updated_at": NOW,
    }
    return Solve(**(values | changes))


def _session(name: str) -> SolveSession:
    return SolveSession(
        id=uuid4(), user_id=UserId.new(), name=name, created_at=NOW, updated_at=NOW
    )


@pytest.mark.parametrize("duration_ms", [0, MAX_DURATION_MS])
def test_solve_accepts_the_limits_of_the_duration(duration_ms: int) -> None:
    assert _solve(duration_ms=duration_ms).duration_ms == duration_ms


@pytest.mark.parametrize(
    "changes",
    [
        {"id": UUID("00000000-0000-1000-8000-000000000000")},
        {"duration_ms": -1},
        {"duration_ms": MAX_DURATION_MS + 1},
        {"scramble": " "},
        {"scramble": "R" * (MAX_SCRAMBLE_LENGTH + 1)},
        {"scramble": "R\x00U"},
        {"note": " "},
        {"note": "x" * (MAX_NOTE_LENGTH + 1)},
        {"reconstruction": "R" * (MAX_RECONSTRUCTION_LENGTH + 1)},
        {"reconstruction": "R\x00U"},
        {"solved_at": datetime(2026, 12, 22)},
    ],
)
def test_solve_rejects_invalid_values(changes: dict[str, Any]) -> None:
    with pytest.raises(InvalidSolveError):
        _solve(**changes)


def test_penalty_never_changes_the_measured_time() -> None:
    solve = _solve()

    corrected = solve.changed({"penalty": Penalty.DNF}, LATER)

    assert corrected.penalty == Penalty.DNF
    assert corrected.duration_ms == solve.duration_ms
    assert corrected.updated_at == LATER


def test_correction_without_a_change_keeps_updated_at() -> None:
    solve = _solve()

    assert solve.changed({"penalty": Penalty.NONE}, LATER) == solve
    assert solve.changed({"note": None}, LATER) == solve
    assert solve.changed({}, LATER) == solve


def test_changes_do_not_move_updated_at_backwards() -> None:
    earlier = NOW - timedelta(minutes=1)

    solve = _solve().changed({"penalty": Penalty.PLUS_TWO}, earlier)

    assert solve.updated_at == NOW
    assert _session("Morning").changed({"name": "Evening"}, earlier).updated_at == NOW
    assert _session("Morning").changed({"folder": "Warm-up"}, earlier).updated_at == NOW


@pytest.mark.parametrize(
    "name", ["", " ", "x" * (MAX_SESSION_NAME_LENGTH + 1), "a\x00b"]
)
def test_session_rejects_invalid_names(name: str) -> None:
    with pytest.raises(InvalidSolveSessionError):
        _session(name)
    with pytest.raises(InvalidSolveSessionError):
        _session("Morning").changed({"name": name}, LATER)
    with pytest.raises(InvalidSolveSessionError):
        _session("Morning").changed({"folder": name}, LATER)


def test_moving_a_session_where_it_is_changes_nothing() -> None:
    session = _session("Morning").changed({"folder": "Competitions"}, LATER)

    assert (session.folder, session.updated_at) == ("Competitions", LATER)
    assert (
        session.changed({"folder": "Competitions"}, LATER + timedelta(days=1))
        is session
    )
    assert session.changed({"folder": None}, LATER).folder is None


@pytest.mark.parametrize(
    ("penalty", "expected"),
    [(Penalty.NONE, 12_500), (Penalty.PLUS_TWO, 14_500), (Penalty.DNF, None)],
)
def test_the_result_includes_the_penalty(
    penalty: Penalty, expected: int | None
) -> None:
    assert _solve(penalty=penalty).result_ms == expected
