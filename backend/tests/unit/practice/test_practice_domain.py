from datetime import UTC, datetime
from typing import Any
from uuid import UUID, uuid4

import pytest

from src.modules.practice.domain import (
    MAX_ATTEMPT_COUNT,
    MAX_AVERAGE_MS,
    Drill,
    DrillResult,
    InvalidDrillResultError,
)
from src.shared.domain import UserId

NOW = datetime(2026, 12, 25, 12, tzinfo=UTC)

# What each drill measures.
VALID: dict[Drill, dict[str, Any]] = {
    Drill.NAME_THE_CASE: {"success_count": 8, "average_ms": 3_000},
    Drill.ONE_ALGORITHM: {"case_id": "pll-t", "average_ms": 3_340},
    Drill.SLOWEST_CASES: {"average_ms": 4_120},
    Drill.WHITE_CROSS: {"success_count": 2},
    Drill.SLOW_SOLVE: {"success_count": 0, "average_ms": 84_000},
}


def _result(drill: Drill = Drill.NAME_THE_CASE, **changes: Any) -> DrillResult:
    values: dict[str, Any] = {
        "id": uuid4(),
        "user_id": UserId.new(),
        "drill": drill,
        "case_id": None,
        "attempt_count": 10,
        "success_count": None,
        "average_ms": None,
        "finished_at": NOW,
        "created_at": NOW,
    }
    return DrillResult(**(values | VALID[drill] | changes))


@pytest.mark.parametrize("drill", Drill)
def test_result_has_what_its_drill_measures(drill: Drill) -> None:
    result = _result(drill)

    assert {name: getattr(result, name) for name in VALID[drill]} == VALID[drill]


@pytest.mark.parametrize("drill", Drill)
@pytest.mark.parametrize(
    ("name", "value"),
    [("case_id", "pll-t"), ("success_count", 1), ("average_ms", 1_000)],
)
def test_result_needs_all_measures_of_its_drill_and_no_others(
    drill: Drill, name: str, value: Any
) -> None:
    wrong = None if name in VALID[drill] else value

    with pytest.raises(InvalidDrillResultError, match=name):
        _result(drill, **{name: wrong})


@pytest.mark.parametrize(
    "changes",
    [
        {"success_count": 0},
        {"success_count": 10},
        {"average_ms": 0},
        {"average_ms": MAX_AVERAGE_MS},
        {"attempt_count": MAX_ATTEMPT_COUNT},
    ],
)
def test_result_accepts_the_limits(changes: dict[str, Any]) -> None:
    assert _result(**changes)


@pytest.mark.parametrize(
    "changes",
    [
        {"id": UUID("00000000-0000-1000-8000-000000000000")},
        {"attempt_count": 0, "success_count": 0},
        {"attempt_count": MAX_ATTEMPT_COUNT + 1},
        {"success_count": -1},
        {"success_count": 11},
        {"average_ms": -1},
        {"average_ms": MAX_AVERAGE_MS + 1},
        {"finished_at": datetime(2026, 12, 25)},
        {"created_at": datetime(2026, 12, 25)},
    ],
)
def test_result_rejects_invalid_values(changes: dict[str, Any]) -> None:
    with pytest.raises(InvalidDrillResultError):
        _result(**changes)


@pytest.mark.parametrize("case_id", ["pll-ga", "oll-57", "f2l-41"])
def test_result_accepts_the_cases_of_all_sets(case_id: str) -> None:
    assert _result(Drill.ONE_ALGORITHM, case_id=case_id).case_id == case_id


@pytest.mark.parametrize("case_id", ["", "t", "PLL-T", "zbll-1", "pll-", "pll-t\n"])
def test_result_rejects_other_case_ids(case_id: str) -> None:
    with pytest.raises(InvalidDrillResultError):
        _result(Drill.ONE_ALGORITHM, case_id=case_id)
