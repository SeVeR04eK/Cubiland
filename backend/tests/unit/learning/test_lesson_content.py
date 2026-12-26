from collections.abc import Callable
from dataclasses import asdict
from typing import Any

import pytest
from pydantic import TypeAdapter

from src.modules.learning.domain import InvalidCourseContentError, LessonContent
from src.modules.learning.domain.lesson_content import (
    ContentBlock,
    HeadingBlock,
    ImageBlock,
    ListBlock,
    MovesBlock,
    ParagraphBlock,
    PracticeBlock,
)
from src.modules.learning.presentation.schemas import LessonContentResponse

BLOCKS: tuple[ContentBlock, ...] = (
    HeadingBlock("Make a daisy"),
    ParagraphBlock("Find the white edges."),
    ListBlock(style="ordered", items=("First", "Second")),
    MovesBlock(notation="R U R' U'", description="One round."),
    ImageBlock(src="/lessons/beginner-3x3x3/daisy.svg", alt="Four white edges"),
    PracticeBlock("Build it three times."),
    PracticeBlock("Repeat it six times.", needs_scramble=False),
)


def test_a_stored_exercise_without_the_field_needs_a_scramble() -> None:
    stored = {"type": "practice", "text": "Build it three times."}
    assert TypeAdapter(PracticeBlock).validate_python(stored).needs_scramble


def test_every_block_type_can_be_stored_and_served() -> None:
    # The domain, the stored JSON and the API describe the blocks separately;
    # this fails when a block type is missing from one of them.
    content = LessonContent(version=1, objective="Solve the cross.", blocks=BLOCKS)
    adapter = TypeAdapter(LessonContent)

    stored = adapter.dump_python(content, mode="json")
    served = LessonContentResponse.model_validate(content).model_dump(mode="json")

    assert adapter.validate_python(asdict(content)) == content
    assert adapter.validate_python(stored) == content
    assert served == stored


@pytest.mark.parametrize(
    "notation", ["R", "U2", "F'", "Rw2 M' x y'", "r U2 f'", "R U R' U'"]
)
def test_valid_notation_is_accepted(notation: str) -> None:
    assert MovesBlock(notation, "Turn.").notation == notation


@pytest.mark.parametrize(
    "notation",
    ["", "R3", "RU", "rw", "m", "R  U", "R’", "Q", "R U,", "R\n", "R " * 100 + "R"],
)
def test_invalid_notation_is_rejected(notation: str) -> None:
    with pytest.raises(InvalidCourseContentError):
        MovesBlock(notation, "Turn.")


@pytest.mark.parametrize(
    "src",
    [
        "https://example.com/daisy.svg",
        "/lessons/../secret.svg",
        "/lessons/daisy.svg",
        "/lessons/beginner/daisy.gif",
        "lessons/beginner/daisy.svg",
    ],
)
def test_image_outside_the_lesson_folders_is_rejected(src: str) -> None:
    with pytest.raises(InvalidCourseContentError):
        ImageBlock(src=src, alt="Daisy")


VERSION_2: Any = 2


@pytest.mark.parametrize(
    "build",
    [
        lambda: HeadingBlock(" "),
        lambda: ParagraphBlock("a\x00b"),
        lambda: PracticeBlock("a" * 2001),
        lambda: ListBlock(style="ordered", items=()),
        lambda: ListBlock(style="ordered", items=("First", "")),
        lambda: ImageBlock(src="/lessons/beginner/daisy.svg", alt=""),
        lambda: ImageBlock(src="/lessons/beginner/daisy.svg", alt="A", caption=""),
        lambda: LessonContent(version=1, objective=" ", blocks=BLOCKS),
        lambda: LessonContent(version=1, objective="Solve.", blocks=()),
        lambda: LessonContent(version=VERSION_2, objective="Solve.", blocks=BLOCKS),
    ],
)
def test_malformed_content_is_rejected(build: Callable[[], object]) -> None:
    with pytest.raises(InvalidCourseContentError):
        build()
