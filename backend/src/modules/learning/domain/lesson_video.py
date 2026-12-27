"""A lesson as a video: a cube does the moves while the text runs along.

There is no file. The video is a script of short captions and moves, which the
website plays on its cube, so every lesson with moves has one, and it always
says the same as the text.
"""

import re
from dataclasses import dataclass

from src.modules.learning.domain.lesson_content import (
    HeadingBlock,
    ImageBlock,
    LessonContent,
    ListBlock,
    MovesBlock,
    ParagraphBlock,
    PracticeBlock,
)

type VideoScene = ParagraphBlock | MovesBlock | ImageBlock

# Three lines or so, which can be read before the picture changes.
MAX_CAPTION_LENGTH = 160
# Before the first heading. Short, because it names a short piece of the bar.
FIRST_TITLE = "Start"
PRACTICE_TITLE = "Practice"

_SENTENCE_END = re.compile(r"(?<=[.!?:])\s+")


@dataclass(frozen=True, slots=True)
class VideoPart:
    title: str
    scenes: tuple[VideoScene, ...]


def video_of(content: LessonContent) -> tuple[VideoPart, ...]:
    """The parts of a lesson's video, or none if the lesson has no moves."""
    blocks = content.blocks
    if not any(isinstance(block, MovesBlock) for block in blocks):
        return ()
    parts: list[tuple[str, list[VideoScene]]] = [
        (FIRST_TITLE, [*_captions(content.objective)])
    ]
    for block in blocks:
        match block:
            case HeadingBlock():
                parts.append((block.text, []))
            case PracticeBlock():
                parts.append((PRACTICE_TITLE, [*_captions(block.text)]))
            case ParagraphBlock():
                parts[-1][1].extend(_captions(block.text))
            case ListBlock():
                for number, item in enumerate(block.items, start=1):
                    first, *more = _captions(item)
                    if block.style == "ordered":
                        first = ParagraphBlock(f"{number}. {first.text}")
                    parts[-1][1].extend([first, *more])
            case MovesBlock():
                # The cube turns during the last caption.
                *before, last = _captions(block.description)
                parts[-1][1].extend(before)
                parts[-1][1].append(MovesBlock(block.notation, last.text))
            case ImageBlock():
                parts[-1][1].append(block)
    return tuple(VideoPart(title, tuple(scenes)) for title, scenes in parts if scenes)


def _captions(text: str) -> list[ParagraphBlock]:
    """Cut a text between its sentences, and put short ones together."""
    captions: list[str] = []
    for sentence in _SENTENCE_END.split(text.strip()):
        if captions and len(captions[-1]) + 1 + len(sentence) <= MAX_CAPTION_LENGTH:
            captions[-1] += f" {sentence}"
        else:
            captions.append(sentence)
    return [ParagraphBlock(caption) for caption in captions]
