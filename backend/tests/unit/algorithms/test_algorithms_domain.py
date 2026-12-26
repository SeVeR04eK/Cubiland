from datetime import UTC, datetime
from typing import Any
from uuid import UUID, uuid4

import pytest

from src.modules.algorithms.domain import (
    CASE_IDS,
    MAX_DURATION_MS,
    AlgorithmAttempt,
    InvalidAlgorithmAttemptError,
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
