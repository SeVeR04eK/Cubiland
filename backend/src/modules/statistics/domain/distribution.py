"""How many solves took how long, in steps that are easy to read."""

from bisect import bisect_left
from collections.abc import Iterable
from dataclasses import dataclass

_SECOND = 1_000
_MINUTE = 60 * _SECOND
_HOUR = 60 * _MINUTE
_STEPS_MS = (
    *(100, 200, 500),
    *(count * _SECOND for count in (1, 2, 5, 10, 20, 30)),
    *(count * _MINUTE for count in (1, 2, 5, 10, 20, 30)),
    *(count * _HOUR for count in (1, 2, 3)),
)
# As many as can stand beside each other on a phone.
MAX_RANGES = 10


@dataclass(frozen=True, slots=True, kw_only=True)
class TimeRange:
    from_ms: int
    # None for the last range if it holds every slower solve as well.
    to_ms: int | None
    solve_count: int


@dataclass(frozen=True, slots=True, kw_only=True)
class TimeDistribution:
    """Ranges of the same size without a gap, from the fastest solve on."""

    step_ms: int
    ranges: list[TimeRange]


def distribute(times_ms: Iterable[int]) -> TimeDistribution | None:
    """Count the times in at most ``MAX_RANGES`` ranges; None without any.

    A few very slow solves would leave all others in one range. So the slowest
    5 % do not decide the size of the ranges, and share the last one if they do
    not fit.
    """
    ordered = sorted(times_ms)
    if not ordered:
        return None
    fastest, usual = ordered[0], ordered[(len(ordered) * 95 + 99) // 100 - 1]

    def ranges_to(time_ms: int, step: int) -> int:
        return time_ms // step - fastest // step + 1

    # With one range left for the slowest solves.
    step_ms = next(
        (step for step in _STEPS_MS if ranges_to(usual, step) < MAX_RANGES),
        _STEPS_MS[-1],
    )
    needed = ranges_to(ordered[-1], step_ms)
    first = fastest // step_ms
    ranges = []
    counted = 0
    for number in range(min(needed, MAX_RANGES)):
        is_open = number == MAX_RANGES - 1 and needed > MAX_RANGES
        end = (first + number + 1) * step_ms
        reached = len(ordered) if is_open else bisect_left(ordered, end)
        ranges.append(
            TimeRange(
                from_ms=end - step_ms,
                to_ms=None if is_open else end,
                solve_count=reached - counted,
            )
        )
        counted = reached
    return TimeDistribution(step_ms=step_ms, ranges=ranges)
