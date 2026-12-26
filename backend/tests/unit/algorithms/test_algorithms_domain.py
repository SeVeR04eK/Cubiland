from datetime import UTC, datetime
from typing import Any
from uuid import UUID, uuid4

import pytest

from src.modules.algorithms.domain import (
    CASE_IDS,
    MAX_DURATION_MS,
    MAX_MOVES_LENGTH,
    AlgorithmAttempt,
    ChosenAlgorithm,
    InvalidAlgorithmAttemptError,
    InvalidChosenAlgorithmError,
)
from src.shared.domain import UserId

NOW = datetime(2026, 12, 25, 12, tzinfo=UTC)


def _attempt(**changes: Any) -> AlgorithmAttempt:
    values: dict[str, Any] = {
        "id": uuid4(),
        "user_id": UserId.new(),
        "case_id": "pll-t",
        "duration_ms": 3_340,
        "performed_at": NOW,
        "created_at": NOW,
    }
    return AlgorithmAttempt(**(values | changes))


def test_every_set_has_all_of_its_cases() -> None:
    assert sum(case_id.startswith("pll-") for case_id in CASE_IDS) == 21
    assert sum(case_id.startswith("oll-") for case_id in CASE_IDS) == 57
    assert sum(case_id.startswith("f2l-") for case_id in CASE_IDS) == 41


@pytest.mark.parametrize(
    "changes",
    [
        {"duration_ms": 0},
        {"duration_ms": MAX_DURATION_MS},
        {"case_id": "pll-ga"},
        {"case_id": "oll-1"},
        {"case_id": "oll-57"},
    ],
)
def test_attempt_accepts_the_limits(changes: dict[str, Any]) -> None:
    assert _attempt(**changes)


@pytest.mark.parametrize(
    "changes",
    [
        {"id": UUID("00000000-0000-1000-8000-000000000000")},
        {"case_id": "pll-q"},
        {"case_id": "oll-0"},
        {"case_id": "oll-58"},
        {"case_id": "PLL-T"},
        {"duration_ms": -1},
        {"duration_ms": MAX_DURATION_MS + 1},
        {"performed_at": datetime(2026, 12, 25)},
        {"created_at": datetime(2026, 12, 25)},
    ],
)
def test_attempt_rejects_invalid_values(changes: dict[str, Any]) -> None:
    with pytest.raises(InvalidAlgorithmAttemptError):
        _attempt(**changes)


def _choice(**changes: Any) -> ChosenAlgorithm:
    values: dict[str, Any] = {
        "user_id": UserId.new(),
        "case_id": "pll-t",
        "moves": "R U R' U'",
        "chosen_at": NOW,
    }
    return ChosenAlgorithm(**(values | changes))


@pytest.mark.parametrize(
    "moves",
    ["U", "x R' U R' D2 R U' R' D2 R2 x'", "S R U R' U' R' F R f'", "M2 E u2 y"],
)
def test_choice_accepts_the_moves_of_a_cube(moves: str) -> None:
    assert _choice(moves=moves).moves == moves


@pytest.mark.parametrize(
    "changes",
    [
        {"case_id": "pll-q"},
        {"moves": ""},
        {"moves": "R U Q"},
        {"moves": "R  U"},
        {"moves": "R U\n"},
        {"moves": "R3"},
        {"moves": " ".join(["R"] * (MAX_MOVES_LENGTH // 2 + 1))},
        {"chosen_at": NOW.replace(tzinfo=None)},
    ],
)
def test_choice_rejects_invalid_values(changes: dict[str, Any]) -> None:
    with pytest.raises(InvalidChosenAlgorithmError):
        _choice(**changes)
