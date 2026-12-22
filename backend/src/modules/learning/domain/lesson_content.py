"""The versioned schema of a lesson's structured content.

One definition is used for the content files, the JSONB column and the API
response, so the three cannot drift apart. It is written with Pydantic, unlike
the other domain types: the blocks are a tagged union of plain data, and a
second hand-written set of classes would only repeat this one.

Adding a block type or an optional field is compatible with stored lessons.
Any other change needs a new ``version`` and a migration of the stored rows,
because reading a lesson validates it again.
"""

from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, StringConstraints

# PostgreSQL's jsonb cannot store NUL characters, hence the pattern.
Text = Annotated[
    str,
    StringConstraints(
        strip_whitespace=True, min_length=1, max_length=2000, pattern=r"^[^\x00]*$"
    ),
]

_MOVE = r"(?:[UDLRFB]w?|[MESxyz])(?:2|')?"
# Singmaster notation separated by single spaces, for example "R U R' U'". A
# typo in an algorithm would teach a wrong solution, so it fails validation.
Notation = Annotated[
    str,
    StringConstraints(
        strip_whitespace=True, max_length=200, pattern=rf"^{_MOVE}(?: {_MOVE})*$"
    ),
]

# Lesson images are static files of the frontend: frontend/public/lessons/.
ImagePath = Annotated[
    str,
    StringConstraints(
        max_length=200,
        pattern=r"^/lessons/[a-z0-9-]+/[a-z0-9-]+\.(?:svg|png|webp|jpg)$",
    ),
]


class _ContentModel(BaseModel):
    # Unknown fields are rejected: a misspelt one would otherwise be dropped
    # silently and the text it holds would never reach the lesson.
    model_config = ConfigDict(extra="forbid", frozen=True)


class HeadingBlock(_ContentModel):
    type: Literal["heading"]
    text: Text


class ParagraphBlock(_ContentModel):
    type: Literal["paragraph"]
    text: Text


class ListBlock(_ContentModel):
    type: Literal["list"]
    style: Literal["ordered", "unordered"]
    items: tuple[Text, ...] = Field(min_length=1)


class MovesBlock(_ContentModel):
    """A move or an algorithm with an explanation of what it does."""

    type: Literal["moves"]
    notation: Notation
    description: Text


class ImageBlock(_ContentModel):
    type: Literal["image"]
    src: ImagePath
    alt: Text
    caption: Text | None = None


class PracticeBlock(_ContentModel):
    """An exercise the learner does on their own cube."""

    type: Literal["practice"]
    text: Text


ContentBlock = Annotated[
    HeadingBlock | ParagraphBlock | ListBlock | MovesBlock | ImageBlock | PracticeBlock,
    Field(discriminator="type"),
]


class LessonContent(_ContentModel):
    version: Literal[1]
    objective: Text = Field(description="What the learner can do after the lesson.")
    blocks: tuple[ContentBlock, ...] = Field(min_length=1)
