from typing import Any

import pytest
from pydantic import ValidationError

from src.modules.learning.domain import LessonContent


def _content(*blocks: dict[str, Any], **fields: Any) -> dict[str, Any]:
    return {
        "version": 1,
        "objective": "Solve the cross.",
        "blocks": list(blocks) or [{"type": "paragraph", "text": "Text."}],
        **fields,
    }


def test_every_block_type_survives_the_round_trip_through_json() -> None:
    raw = _content(
        {"type": "heading", "text": "Make a daisy"},
        {"type": "paragraph", "text": "Find the white edges."},
        {"type": "list", "style": "ordered", "items": ["First", "Second"]},
        {"type": "moves", "notation": "R U R' U'", "description": "One round."},
        {
            "type": "image",
            "src": "/lessons/beginner-3x3x3/daisy.svg",
            "alt": "Four white edges around the yellow centre",
            "caption": None,
        },
        {"type": "practice", "text": "Build it three times."},
    )

    content = LessonContent.model_validate(raw)

    assert content.model_dump(mode="json") == raw


@pytest.mark.parametrize("notation", ["R", "U2", "F'", "Rw2 M' x y'", "R U R' U'"])
def test_valid_notation_is_accepted(notation: str) -> None:
    LessonContent.model_validate(
        _content({"type": "moves", "notation": notation, "description": "Turn."})
    )


@pytest.mark.parametrize("notation", ["", "R3", "RU", "r", "R  U", "R’", "Q", "R U,"])
def test_invalid_notation_is_rejected(notation: str) -> None:
    with pytest.raises(ValidationError):
        LessonContent.model_validate(
            _content({"type": "moves", "notation": notation, "description": "Turn."})
        )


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
    with pytest.raises(ValidationError):
        LessonContent.model_validate(
            _content({"type": "image", "src": src, "alt": "Daisy"})
        )


@pytest.mark.parametrize(
    "raw",
    [
        _content(version=2),
        _content(objective="  "),
        _content(blocks=[]),
        _content(extra="field"),
        _content({"type": "video", "url": "x"}),
        _content({"type": "paragraph", "text": "a\x00b"}),
        _content({"type": "paragraph", "text": "Text.", "colour": "red"}),
        _content({"type": "list", "style": "ordered", "items": []}),
        _content({"type": "image", "src": "/lessons/beginner/daisy.svg"}),
    ],
)
def test_malformed_content_is_rejected(raw: dict[str, Any]) -> None:
    with pytest.raises(ValidationError):
        LessonContent.model_validate(raw)
