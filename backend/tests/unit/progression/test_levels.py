import pytest

from src.modules.progression.domain import ACHIEVEMENTS, LEVELS, level_at


def test_each_level_costs_more_than_the_one_before() -> None:
    assert [level.starts_at for level in LEVELS] == [0, 45, 135, 270, 450, 675]
    assert [level.stars_per_sticker for level in LEVELS] == [5, 10, 15, 20, 25, 30]


@pytest.mark.parametrize(
    ("stars", "number"),
    [(0, 1), (44, 1), (45, 2), (134, 2), (674, 5), (675, 6), (5_000, 6)],
)
def test_the_level_follows_from_the_stars(stars: int, number: int) -> None:
    assert level_at(stars).number == number


def test_the_achievements_are_enough_for_a_complete_cube() -> None:
    assert sum(rule.stars for rule in ACHIEVEMENTS) >= LEVELS[-1].ends_at
