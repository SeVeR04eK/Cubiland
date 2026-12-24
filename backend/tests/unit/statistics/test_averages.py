import random
from uuid import uuid4

import pytest

from src.modules.statistics.domain import (
    METRIC_RULES,
    Metric,
    MetricCalculator,
    MetricResult,
    Result,
    SolveRange,
    left_out,
    mean_ms,
    result_of,
)

DNF = Result(time_ms=None)
SESSION = uuid4()


def _calculate(times_oldest_first: list[int | None]) -> dict[Metric, MetricResult]:
    calculator = MetricCalculator()
    calculator.add(SESSION, times_oldest_first[::-1])
    return {item.metric: item for item in calculator.results()}


def _current(metric: Metric, times_oldest_first: list[int | None]) -> Result | None:
    return _calculate(times_oldest_first)[metric].current


def test_metrics_are_listed_from_the_single_to_the_longest_average() -> None:
    assert list(_calculate([])) == list(Metric)


def test_mo3_is_the_plain_mean_of_three_solves() -> None:
    assert _current(Metric.MO3, [10_000, 11_000, 15_000]) == Result(12_000)


def test_one_dnf_makes_mo3_a_dnf() -> None:
    assert _current(Metric.MO3, [10_000, None, 15_000]) == DNF


def test_ao5_leaves_out_the_best_and_the_worst_solve() -> None:
    times: list[int | None] = [1_000, 12_000, 10_000, 14_000, 99_000]

    assert _current(Metric.AO5, times) == Result(12_000)


def test_one_dnf_is_the_worst_solve_of_an_ao5() -> None:
    times: list[int | None] = [10_000, None, 12_000, 14_000, 9_000]

    assert _current(Metric.AO5, times) == Result(12_000)


@pytest.mark.parametrize(
    ("metric", "solves", "allowed_dnfs"),
    [
        (Metric.SINGLE, 1, 0),
        (Metric.MO3, 3, 0),
        (Metric.AO5, 5, 1),
        (Metric.AO12, 12, 1),
        (Metric.AO25, 25, 2),
        (Metric.AO50, 50, 3),
        (Metric.AO100, 100, 5),
    ],
)
def test_solves_and_dnfs_of_every_metric(
    metric: Metric, solves: int, allowed_dnfs: int
) -> None:
    # Too few solves are no value, also if some of them are DNFs.
    assert _current(metric, [None] * (solves - 1)) is None

    timed: list[int | None] = [10_000] * (solves - allowed_dnfs)
    assert _current(metric, [*timed, *[None] * allowed_dnfs]) == Result(10_000)
    assert _current(metric, [*timed[1:], *[None] * (allowed_dnfs + 1)]) == DNF


@pytest.mark.parametrize(
    ("metric", "trim"),
    [(Metric.AO12, 1), (Metric.AO25, 2), (Metric.AO50, 3), (Metric.AO100, 5)],
)
def test_as_many_best_solves_as_worst_ones_are_left_out(
    metric: Metric, trim: int
) -> None:
    solves = METRIC_RULES[metric].solves
    middle: list[int | None] = [20_000] * (solves - 2 * trim)

    outliers: list[int | None] = [1] * trim + [90_000] * trim
    assert _current(metric, middle + outliers) == Result(20_000)
    # One more fast solve than is left out counts.
    result = _current(metric, middle[1:] + [1] * (trim + 1) + [90_000] * trim)
    assert result is not None
    assert result.time_ms is not None
    assert result.time_ms < 20_000


def test_current_uses_the_newest_solves_and_best_any_consecutive_ones() -> None:
    mo3 = _calculate([30_000, 10_000, 10_000, 10_000, 30_000, 40_000])[Metric.MO3]

    assert mo3.current == Result(26_667)
    assert mo3.best == Result(10_000)


def test_best_is_a_dnf_only_when_every_result_is_one() -> None:
    assert _calculate([None])[Metric.SINGLE].best == DNF
    assert _calculate([None, 10_000, None])[Metric.SINGLE] == MetricResult(
        Metric.SINGLE, current=DNF, best=Result(10_000)
    )


def test_a_solve_of_zero_is_not_a_dnf() -> None:
    assert _current(Metric.MO3, [0, 0, 0]) == Result(0)


@pytest.mark.parametrize(
    ("total_ms", "count", "expected"),
    [
        (0, 0, None),
        (0, 2, 0),
        (10, 3, 3),
        (11, 3, 4),
        # Exactly half is rounded up, to an even number as well as to an odd one.
        (1, 2, 1),
        (3, 2, 2),
        (5, 2, 3),
    ],
)
def test_mean_is_rounded_half_up(
    total_ms: int, count: int, expected: int | None
) -> None:
    assert mean_ms(total_ms, count) == expected


def test_mean_leaves_out_dnfs_but_the_count_does_not() -> None:
    calculator = MetricCalculator()
    calculator.add(SESSION, [10_000, None, 20_001])

    assert calculator.mean_ms == 15_001
    assert calculator.solve_count == 3


def test_mean_without_a_time_has_no_value() -> None:
    calculator = MetricCalculator()
    calculator.add(SESSION, [None])

    assert calculator.mean_ms is None


def _average(times: list[int | None], trim: int) -> Result:
    """The definition, written as directly as possible."""
    ranked = sorted(times, key=lambda item: (item is None, item or 0))
    counting = ranked[trim : len(ranked) - trim]
    timed = [item for item in counting if item is not None]
    if len(timed) < len(counting):
        return DNF
    return Result(mean_ms(sum(timed), len(timed)))


def test_history_in_parts_gives_the_results_of_the_definition() -> None:
    generator = random.Random(3)
    # Few different times, so that equal ones enter and leave the averages.
    times = [
        None if generator.random() < 0.06 else generator.randrange(9_000, 9_040)
        for _ in range(400)
    ]
    newest_first = times[::-1]
    calculator = MetricCalculator()
    for start in range(0, len(times), 7):
        calculator.add(SESSION, newest_first[start : start + 7])

    for item in calculator.results():
        rule = METRIC_RULES[item.metric]
        averages = [
            _average(times[start : start + rule.solves], rule.trim)
            for start in range(len(times) - rule.solves + 1)
        ]
        timed = [result.time_ms for result in averages if result.time_ms is not None]
        assert timed, item.metric
        assert item.current == averages[-1]
        assert item.best == Result(min(timed))
        # The best range holds the solves of the best average.
        best = calculator.best_range(item.metric)
        assert best is not None
        solves = newest_first[best.offset : best.offset + best.count]
        assert len(solves) == rule.solves
        assert _average(solves, rule.trim) == item.best


def test_no_average_mixes_the_solves_of_two_sessions() -> None:
    calculator = MetricCalculator()
    # Five solves in a row, but not in one session.
    calculator.add(uuid4(), [8_000, 8_000, 9_000])
    calculator.add(uuid4(), [7_000, 7_000])

    results = {item.metric: item for item in calculator.results()}
    assert results[Metric.SINGLE].best == Result(7_000)
    assert results[Metric.MO3].best == Result(8_333)
    assert results[Metric.AO5].best is None
    assert calculator.solve_count == 5
    assert calculator.mean_ms == 7_800


def test_best_is_the_best_of_all_sessions_and_current_of_the_first() -> None:
    calculator = MetricCalculator()
    calculator.add(uuid4(), [20_000, 20_000])
    calculator.add(uuid4(), [12_000, 12_000, 12_000])
    calculator.add(uuid4(), [11_000, 11_000, 11_000, 30_000])
    calculator.add(uuid4(), [13_000, 13_000, 13_000])

    mo3 = {item.metric: item for item in calculator.results()}[Metric.MO3]
    # The newest session has too few solves for one.
    assert mo3 == MetricResult(Metric.MO3, current=None, best=Result(11_000))


def test_the_best_range_is_counted_from_the_newest_solve_of_its_session() -> None:
    calculator = MetricCalculator([Metric.MO3])
    newer, older = uuid4(), uuid4()
    calculator.add(newer, [20_000, 20_000, 20_000, 20_000])
    # In two parts, with the best solves on both sides.
    calculator.add(older, [30_000, 30_000, 11_000])
    assert calculator.best_range(Metric.MO3) == SolveRange(newer, 0, 3)
    calculator.add(older, [11_000, 11_000, 30_000])

    assert calculator.best_range(Metric.MO3) == SolveRange(older, 2, 3)


def test_without_enough_solves_there_is_no_best_range() -> None:
    calculator = MetricCalculator()
    calculator.add(SESSION, [10_000, 10_000])

    assert calculator.best_range(Metric.SINGLE) == SolveRange(SESSION, 0, 1)
    assert calculator.best_range(Metric.MO3) is None


@pytest.mark.parametrize(
    ("metric", "times", "expected"),
    [
        (Metric.MO3, [10_000, None, 12_000], set()),
        (Metric.AO5, [12_000, 9_000, 11_000, 15_000, 10_000], {1, 3}),
        (Metric.AO5, [12_000, 9_000, None, 15_000, 10_000], {1, 2}),
        # Of equal solves, one is left out at each end.
        (Metric.AO5, [9_000] * 5, {0, 4}),
        (Metric.AO25, [*range(25)], {0, 1, 23, 24}),
        (Metric.AO50, [*range(50)], {0, 1, 2, 47, 48, 49}),
        (Metric.AO100, [*range(100)], {0, 1, 2, 3, 4, 95, 96, 97, 98, 99}),
    ],
)
def test_the_fastest_and_slowest_solves_are_left_out(
    metric: Metric, times: list[int | None], expected: set[int]
) -> None:
    assert left_out(metric, times) == expected


@pytest.mark.parametrize("metric", list(Metric))
def test_the_result_of_the_right_number_of_solves_is_their_average(
    metric: Metric,
) -> None:
    generator = random.Random(7)
    solves = METRIC_RULES[metric].solves
    for _ in range(50):
        times_ms = [
            None if generator.random() < 0.05 else generator.randint(9_000, 20_000)
            for _ in range(solves)
        ]
        assert result_of(metric, times_ms) == _current(metric, times_ms)
    assert result_of(metric, [10_000] * (solves - 1)) is None
