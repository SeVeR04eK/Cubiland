from dataclasses import dataclass


@dataclass(frozen=True, slots=True, kw_only=True)
class CaseRecord:
    """What all attempts of a user at one case come to. There is at least one."""

    case_id: str
    best_ms: int
    attempt_count: int
