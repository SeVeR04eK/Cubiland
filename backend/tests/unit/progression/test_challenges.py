from datetime import timedelta

import pytest

from src.modules.progression.domain import (
    CHALLENGE_TARGETS,
    FIRST_WEEK,
    ChallengeKind,
    challenges_of,
)

WEEKS = [FIRST_WEEK + timedelta(weeks=number) for number in range(8)]


def test_every_week_has_three_challenges_of_different_kinds() -> None:
    for week in WEEKS:
        assert len({challenge.kind for challenge in challenges_of(week)}) == 3


def test_no_week_has_the_challenges_of_the_one_before() -> None:
    for week in WEEKS[1:]:
        assert challenges_of(week) != challenges_of(week - timedelta(weeks=1))


def test_the_challenges_take_turns() -> None:
    assert [challenges_of(week) for week in WEEKS[4:]] == [
        challenges_of(week) for week in WEEKS[:4]
    ]


@pytest.mark.parametrize("kind", ChallengeKind)
def test_every_kind_has_its_turn(kind: ChallengeKind) -> None:
    targets = {
        challenge.target
        for week in WEEKS
        for challenge in challenges_of(week)
        if challenge.kind is kind
    }
    assert CHALLENGE_TARGETS[kind] == tuple(sorted(targets))
    assert targets
