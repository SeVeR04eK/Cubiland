from datetime import UTC, datetime, timedelta

from src.modules.identity.presentation.sealed_cookies import FernetSeal


class MovingClock:
    def __init__(self) -> None:
        self.time = datetime(2026, 12, 27, 12, tzinfo=UTC)

    def now(self) -> datetime:
        return self.time


def test_a_seal_opens_what_it_has_closed_until_it_is_too_old() -> None:
    clock = MovingClock()
    seal = FernetSeal("secret", "flow", 600, clock)
    sealed = seal.close({"state": "abc"})

    assert "abc" not in sealed
    clock.time += timedelta(seconds=600)
    assert seal.open(sealed) == {"state": "abc"}
    clock.time += timedelta(seconds=1)
    assert seal.open(sealed) is None


def test_a_seal_opens_nothing_else() -> None:
    clock = MovingClock()
    seal = FernetSeal("secret", "flow", 600, clock)
    sealed = seal.close({"state": "abc"})

    assert seal.open(None) is None
    assert seal.open("") is None
    assert seal.open("made up") is None
    assert seal.open(sealed[:-6] + "AAAAAA") is None
    assert FernetSeal("secret", "identity", 600, clock).open(sealed) is None
    assert FernetSeal("another", "flow", 600, clock).open(sealed) is None
