from dataclasses import replace
from datetime import UTC, datetime

import pytest

from src.modules.progression.domain import Goal, GoalKind, InvalidGoalError
from src.modules.statistics.domain import Metric
from src.shared.domain import UserId

GOAL = Goal(
    user_id=UserId.new(),
    kind=GoalKind.AO12,
    target=20_000,
    set_at=datetime(2026, 12, 26, tzinfo=UTC),
)


def test_goals_with_a_time_are_about_a_metric_of_the_statistics() -> None:
    kinds = {kind.value for kind in GoalKind if kind is not GoalKind.SOLVES_A_DAY}

    assert kinds < {metric.value for metric in Metric}


@pytest.mark.parametrize(
    ("kind", "target"),
    [
        (GoalKind.SINGLE, 0),
        (GoalKind.SINGLE, 86_400_001),
        (GoalKind.SOLVES_A_DAY, 0),
        (GoalKind.SOLVES_A_DAY, 1_001),
    ],
)
def test_target_has_limits(kind: GoalKind, target: int) -> None:
    with pytest.raises(InvalidGoalError):
        replace(GOAL, kind=kind, target=target)


def test_naive_timestamps_are_rejected() -> None:
    with pytest.raises(InvalidGoalError):
        replace(GOAL, set_at=datetime(2026, 12, 26))
