"""The versioned structure of a lesson's content.

The blocks are plain values that check their own rules. Reading them from YAML
or JSONB and describing them in the API belong to the outer layers.

Adding a block type or an optional field is compatible with stored lessons.
Any other change needs a new ``version`` and a migration of the stored rows,
because reading a lesson checks it again.
"""

import re
from dataclasses import dataclass
from typing import Literal

from src.modules.learning.domain.exceptions import InvalidCourseContentError

MAX_BLOCK_TEXT_LENGTH = 2000
MAX_NOTATION_LENGTH = 200
MAX_IMAGE_PATH_LENGTH = 200

# "r" is short for "Rw", as in the list of algorithms.
_MOVE = r"(?:[UDLRFB]w?|[udlrfbMESxyz])[2']?"
_NOTATION = re.compile(rf"{_MOVE}(?: {_MOVE})*")
# Lesson images are static files of the frontend: frontend/public/lessons/.
# A file of the frontend, or an image that was uploaded in the admin panel.
_IMAGE_PATH = re.compile(
    r"/lessons/[a-z0-9-]+/[a-z0-9-]+\.(?:svg|png|webp|jpg)|/media/[0-9a-f-]{36}"
)


@dataclass(frozen=True, slots=True)
class HeadingBlock:
    text: str
    type: Literal["heading"] = "heading"

    def __post_init__(self) -> None:
        _validate_text("text", self.text)


@dataclass(frozen=True, slots=True)
class ParagraphBlock:
    text: str
    type: Literal["paragraph"] = "paragraph"

    def __post_init__(self) -> None:
        _validate_text("text", self.text)


@dataclass(frozen=True, slots=True)
class ListBlock:
    style: Literal["ordered", "unordered"]
    items: tuple[str, ...]
    type: Literal["list"] = "list"

    def __post_init__(self) -> None:
        if not self.items:
            raise InvalidCourseContentError("A list needs at least one item.")
        for item in self.items:
            _validate_text("list item", item)


@dataclass(frozen=True, slots=True)
class MovesBlock:
    """A move or an algorithm with an explanation of what it does."""

    notation: str
    description: str
    type: Literal["moves"] = "moves"

    def __post_init__(self) -> None:
        # Singmaster notation separated by single spaces, for example
        # "R U R' U'". A typo in an algorithm would teach a wrong solution.
        if len(self.notation) > MAX_NOTATION_LENGTH or not _NOTATION.fullmatch(
            self.notation
        ):
            raise InvalidCourseContentError(
                f'The notation "{self.notation}" is not valid.'
            )
        _validate_text("description", self.description)


@dataclass(frozen=True, slots=True)
class ImageBlock:
    src: str
    alt: str
    caption: str | None = None
    type: Literal["image"] = "image"

    def __post_init__(self) -> None:
        if len(self.src) > MAX_IMAGE_PATH_LENGTH or not _IMAGE_PATH.fullmatch(self.src):
            raise InvalidCourseContentError(
                f'The image path "{self.src}" is not valid. '
                "Use /lessons/<course>/<file> with an svg, png, webp or jpg file."
            )
        _validate_text("alt", self.alt)
        if self.caption is not None:
            _validate_text("caption", self.caption)


@dataclass(frozen=True, slots=True)
class PracticeBlock:
    """An exercise the learner does on their own cube."""

    text: str
    # Otherwise it begins with a solved cube.
    needs_scramble: bool = True
    type: Literal["practice"] = "practice"

    def __post_init__(self) -> None:
        _validate_text("text", self.text)


ContentBlock = (
    HeadingBlock | ParagraphBlock | ListBlock | MovesBlock | ImageBlock | PracticeBlock
)


@dataclass(frozen=True, slots=True)
class LessonContent:
    version: Literal[1]
    # What the learner can do after the lesson.
    objective: str
    blocks: tuple[ContentBlock, ...]

    def __post_init__(self) -> None:
        if self.version != 1:
            raise InvalidCourseContentError("The content version must be 1.")
        _validate_text("objective", self.objective)
        if not self.blocks:
            raise InvalidCourseContentError("A lesson needs at least one block.")


def _validate_text(field: str, value: str) -> None:
    # PostgreSQL's jsonb cannot store NUL characters.
    if not value.strip() or len(value) > MAX_BLOCK_TEXT_LENGTH or "\x00" in value:
        raise InvalidCourseContentError(f"The {field} is empty, too long or invalid.")
