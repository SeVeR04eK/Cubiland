from dataclasses import dataclass

STICKERS_PER_LEVEL = 9
_LEVEL_COUNT = 6
# A sticker of the first level costs this many stars, one of the second twice as
# many, and so on.
_STARS_PER_STICKER = 5


@dataclass(frozen=True, slots=True, kw_only=True)
class Level:
    """A level is a face of the cube, which fills up sticker by sticker."""

    number: int
    # The stars with which its first sticker is still missing.
    starts_at: int
    stars_per_sticker: int

    @property
    def ends_at(self) -> int:
        return self.starts_at + STICKERS_PER_LEVEL * self.stars_per_sticker


def _build_levels() -> tuple[Level, ...]:
    levels: list[Level] = []
    for number in range(1, _LEVEL_COUNT + 1):
        level = Level(
            number=number,
            starts_at=levels[-1].ends_at if levels else 0,
            stars_per_sticker=number * _STARS_PER_STICKER,
        )
        levels.append(level)
    return tuple(levels)


LEVELS = _build_levels()


def level_at(stars: int) -> Level:
    """The level of a user with this many stars. Nothing comes after the last."""
    return next(level for level in reversed(LEVELS) if level.starts_at <= stars)
