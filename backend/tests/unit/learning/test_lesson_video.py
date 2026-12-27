from src.modules.learning.domain.lesson_content import (
    ContentBlock,
    HeadingBlock,
    ImageBlock,
    LessonContent,
    ListBlock,
    MovesBlock,
    ParagraphBlock,
    PracticeBlock,
)
from src.modules.learning.domain.lesson_video import (
    MAX_CAPTION_LENGTH,
    VideoPart,
    video_of,
)

MOVES = MovesBlock("R U R' U'", "Four moves.")


def _video(*blocks: ContentBlock, objective: str = "Insert it.") -> list[VideoPart]:
    return list(video_of(LessonContent(1, objective=objective, blocks=blocks)))


def test_the_headings_are_the_parts_of_the_video() -> None:
    picture = ImageBlock("/lessons/cfop/cross.svg", "A cross")

    assert _video(
        ParagraphBlock("Take a cube."),
        HeadingBlock("Insert the corner"),
        MOVES,
        picture,
        HeadingBlock("Two ways"),
        ListBlock("ordered", ("From the left", "From the right")),
        ListBlock("unordered", ("Slowly",)),
        PracticeBlock("Do it three times.", needs_scramble=True),
    ) == [
        VideoPart(
            "Start", (ParagraphBlock("Insert it."), ParagraphBlock("Take a cube."))
        ),
        VideoPart("Insert the corner", (MOVES, picture)),
        VideoPart(
            "Two ways",
            (
                ParagraphBlock("1. From the left"),
                ParagraphBlock("2. From the right"),
                ParagraphBlock("Slowly"),
            ),
        ),
        VideoPart("Practice", (ParagraphBlock("Do it three times."),)),
    ]


def test_a_heading_without_anything_below_is_no_part() -> None:
    parts = _video(HeadingBlock("Empty"), HeadingBlock("Full"), MOVES)

    assert [part.title for part in parts] == ["Start", "Full"]


def test_a_lesson_without_moves_has_no_video() -> None:
    assert _video(ParagraphBlock("Look ahead.")) == []


def test_a_long_text_becomes_several_captions() -> None:
    long = "word " * 25 + "word."
    parts = _video(ParagraphBlock(f"One. Two! {long} {long} Three."), MOVES)
    captions = [f"One. Two! {long}", f"{long} Three."]

    assert all(len(caption) <= MAX_CAPTION_LENGTH for caption in captions)
    assert parts[0].scenes[1:] == (*map(ParagraphBlock, captions), MOVES)


def test_the_cube_turns_during_the_last_caption_of_the_moves() -> None:
    long = "word " * 25 + "word."
    parts = _video(MovesBlock("R2", f"{long} {long}"))

    assert parts[0].scenes[1:] == (ParagraphBlock(long), MovesBlock("R2", long))
