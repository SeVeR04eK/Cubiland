from dataclasses import dataclass
from datetime import date
from enum import StrEnum


class CountKind(StrEnum):
    # How many different people came. Has no name.
    VISITORS = "VISITORS"
    # How often a page was opened. The name is its path.
    PAGE = "PAGE"
    # How many visits came from another site. The name is its host.
    REFERRER = "REFERRER"


@dataclass(frozen=True, slots=True, kw_only=True)
class DailyCount:
    """A number of one day in UTC. It says nothing about a single visitor."""

    day: date
    kind: CountKind
    name: str = ""
    count: int
