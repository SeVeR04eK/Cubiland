"""The formulas of the timer statistics (BR-SLV-007 in BUSINESS_RULES.md)."""

from bisect import bisect_left, insort
from collections import deque
from collections.abc import Iterable, Sequence
from dataclasses import dataclass
from enum import StrEnum
from uuid import UUID

# Sorts after every real time, because a DNF counts as the worst result. Solving
# limits a solve to 24 hours.
_DNF = 2**62


class Metric(StrEnum):
    SINGLE = "SINGLE"
    MO3 = "MO3"
    AO5 = "AO5"
    AO12 = "AO12"
    AO25 = "AO25"
    AO50 = "AO50"
    AO100 = "AO100"


@dataclass(frozen=True, slots=True)
class MetricRule:
    """How many consecutive solves count, and how many are left out at each end.

    ``trim`` best and ``trim`` worst solves are left out, so an average can have
    up to ``trim`` DNFs. With more, a DNF is among the solves that count.
    """

    solves: int
    trim: int


# The WCA Regulations define Mo3 and Ao5. The longer averages trim 5 % at each
# end, rounded up, like csTimer and Twisty Timer.
METRIC_RULES = {
    Metric.SINGLE: MetricRule(solves=1, trim=0),
    Metric.MO3: MetricRule(solves=3, trim=0),
    Metric.AO5: MetricRule(solves=5, trim=1),
    Metric.AO12: MetricRule(solves=12, trim=1),
    Metric.AO25: MetricRule(solves=25, trim=2),
    Metric.AO50: MetricRule(solves=50, trim=3),
    Metric.AO100: MetricRule(solves=100, trim=5),
}


@dataclass(frozen=True, slots=True)
class Result:
    """The result of a solve or an average. A DNF has no time."""

    time_ms: int | None

    @property
    def is_dnf(self) -> bool:
        return self.time_ms is None


@dataclass(frozen=True, slots=True)
class MetricResult:
    """Both are None while there are too few solves, which is not a DNF."""

    metric: Metric
    current: Result | None
    best: Result | None


def mean_ms(total_ms: int, count: int) -> int | None:
    """Return the mean in whole milliseconds, half a millisecond rounded up."""
    if count == 0:
        return None
    # In integers, because a float cannot represent every half exactly.
    return (2 * total_ms + count) // (2 * count)


class MetricCalculator:
    """Calculates every metric in one pass over the solves, session by session.

    An average never mixes sessions: ``current`` belongs to the first session
    and ``best`` is the best of any. The calculator keeps no more than the 100
    solves of the longest average, so the history can be read in parts.
    """

    def __init__(self) -> None:
        self._windows = {
            metric: _Window(rule.solves, rule.trim)
            for metric, rule in METRIC_RULES.items()
        }
        self._session_id: UUID | None = None
        self._solve_count = 0
        self._timed_count = 0
        self._total_ms = 0

    def add(self, session_id: UUID, times_ms: Sequence[int | None]) -> None:
        """Add the next older solves of a session. None stands for a DNF.

        The solves of one session have to follow each other.
        """
        if self._session_id not in (None, session_id):
            for window in self._windows.values():
                window.start_older_session()
        self._session_id = session_id
        timed = [time_ms for time_ms in times_ms if time_ms is not None]
        self._solve_count += len(times_ms)
        self._timed_count += len(timed)
        self._total_ms += sum(timed)
        sortable = [_DNF if time_ms is None else time_ms for time_ms in times_ms]
        for window in self._windows.values():
            window.add(sortable)

    @property
    def solve_count(self) -> int:
        return self._solve_count

    @property
    def mean_ms(self) -> int | None:
        """The mean of every solve that is not a DNF."""
        return mean_ms(self._total_ms, self._timed_count)

    def results(self) -> list[MetricResult]:
        return [
            MetricResult(
                metric, window.result(window.current), window.result(window.best)
            )
            for metric, window in self._windows.items()
        ]


class _Window:
    """The consecutive solves of one average, moved along the history."""

    __slots__ = (
        "_is_newest_session",
        "_size",
        "_sorted",
        "_times",
        "_trim",
        "best",
        "current",
    )

    def __init__(self, size: int, trim: int) -> None:
        self._size = size
        self._trim = trim
        self._times: deque[int] = deque()
        self._sorted: list[int] = []
        self._is_newest_session = True
        # Sums of the solves that count, or _DNF. Every sum of a window has the
        # same number of solves, so comparing sums compares the averages, and
        # before rounding.
        self.current: int | None = None
        self.best: int | None = None

    def start_older_session(self) -> None:
        self._times.clear()
        self._sorted.clear()
        self._is_newest_session = False

    def add(self, times_ms: Iterable[int]) -> None:
        # Runs for every solve of a history, so it looks up attributes only once.
        size, start, end = self._size, self._trim, self._size - self._trim
        times, ordered = self._times, self._sorted
        current, best = self.current, self.best
        for time_ms in times_ms:
            times.append(time_ms)
            insort(ordered, time_ms)
            if len(times) < size:
                continue
            total = _DNF if ordered[end - 1] == _DNF else sum(ordered[start:end])
            if current is None and self._is_newest_session:
                # The first full window holds the newest solves.
                current = total
            if best is None or total < best:
                best = total
            # Makes room for the next solve.
            del ordered[bisect_left(ordered, times.popleft())]
        self.current, self.best = current, best

    def result(self, total: int | None) -> Result | None:
        if total is None:
            return None
        if total == _DNF:
            return Result(time_ms=None)
        return Result(mean_ms(total, self._size - 2 * self._trim))
