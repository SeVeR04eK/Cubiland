import random

import pytest

from src.modules.statistics.domain.distribution import MAX_RANGES, distribute


def _counts(times_ms: list[int]) -> dict[int, int]:
    distribution = distribute(times_ms)
    assert distribution is not None
    return {item.from_ms: item.solve_count for item in distribution.ranges}


def test_without_a_time_there_is_nothing_to_count() -> None:
    assert distribute([]) is None


def test_ranges_begin_at_round_times_and_include_empty_ones() -> None:
    times_ms = [58_410, 60_000, 64_999, 65_000, 92_000]

    assert _counts(times_ms) == {
        55_000: 1,
        60_000: 2,
        65_000: 1,
        70_000: 0,
        75_000: 0,
        80_000: 0,
        85_000: 0,
        90_000: 1,
    }


@pytest.mark.parametrize(
    ("times_ms", "step_ms", "ranges"),
    [
        ([9_870], 100, 1),
        ([10_000, 10_000], 100, 1),
        ([8_000, 11_900], 500, 8),
        ([10_000, 19_000], 2_000, 5),
        ([0, 86_402_000], 3 * 3_600_000, 9),
    ],
)
def test_the_size_of_the_ranges_follows_the_times(
    times_ms: list[int], step_ms: int, ranges: int
) -> None:
    distribution = distribute(times_ms)

    assert distribution is not None
    assert distribution.step_ms == step_ms
    assert len(distribution.ranges) == ranges


def test_a_few_slow_solves_share_the_last_range() -> None:
    usual = [10_000 + number * 200 for number in range(40)]

    distribution = distribute([*usual, 21_000, 600_000])

    assert distribution is not None
    assert distribution.step_ms == 1_000
    assert len(distribution.ranges) == MAX_RANGES
    last = distribution.ranges[-1]
    assert (last.from_ms, last.to_ms, last.solve_count) == (19_000, None, 2)


def test_every_time_is_in_the_range_it_belongs_to() -> None:
    generator = random.Random(5)
    for _ in range(300):
        times_ms = [
            round(generator.lognormvariate(10, generator.choice([0.05, 0.3, 2])))
            for _ in range(generator.randint(1, 200))
        ]

        distribution = distribute(times_ms)

        assert distribution is not None
        assert 1 <= len(distribution.ranges) <= MAX_RANGES
        for item in distribution.ranges:
            end = float("inf") if item.to_ms is None else item.to_ms
            assert item.solve_count == sum(
                item.from_ms <= time < end for time in times_ms
            )
        assert distribution.ranges[0].solve_count > 0
