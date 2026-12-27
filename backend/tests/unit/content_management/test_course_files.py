from pathlib import Path
from uuid import uuid4

import pytest

from scripts import import_courses
from src.modules.content_management.application.exceptions import (
    InvalidCourseFilesError,
)
from src.modules.content_management.infrastructure.yaml_courses import load_courses


@pytest.fixture
def root(tmp_path: Path) -> Path:
    """A valid content folder with one course and one lesson."""
    folder = tmp_path / "beginner"
    folder.mkdir()
    (folder / "course.yaml").write_text(
        f"""\
id: {uuid4()}
title: Beginner 3×3×3
description: The layer-by-layer method.
puzzle: 3×3×3
skill_level: BEGINNER
status: PUBLISHED
position: 1
sections:
  - id: {uuid4()}
    title: First layer
    lessons: [white-cross]
""",
        encoding="utf-8",
    )
    _write_lesson(folder / "white-cross.yaml")
    return tmp_path


def _write_lesson(path: Path, extra: str = "") -> None:
    path.write_text(
        f"""\
id: {uuid4()}
title: White cross
status: PUBLISHED
content:
  version: 1
  objective: Build a white cross.
  blocks:
    - type: moves
      notation: R U R' U'
      description: One round.
{extra}""",
        encoding="utf-8",
    )


def _problems(root: Path) -> str:
    with pytest.raises(InvalidCourseFilesError) as error:
        load_courses(root)
    return "\n".join(error.value.problems)


def _edit(path: Path, old: str, new: str) -> None:
    text = path.read_text(encoding="utf-8")
    assert old in text
    path.write_text(text.replace(old, new), encoding="utf-8")


def test_valid_files_are_read(root: Path) -> None:
    (loaded,) = load_courses(root)

    assert loaded.title == "Beginner 3×3×3"
    (section,) = loaded.sections
    assert section.description is None
    assert [lesson.title for lesson in section.lessons] == ["White cross"]


def test_problems_of_all_files_are_reported_together(root: Path) -> None:
    _edit(root / "beginner" / "course.yaml", "position: 1", "position: 0")
    _edit(root / "beginner" / "white-cross.yaml", "R U R' U'", "R U R3")

    problems = _problems(root)

    assert "beginner/course.yaml: position:" in problems
    assert (
        "beginner/white-cross.yaml: content.blocks.0.moves: "
        'Value error, The notation "R U R3" is not valid.'
    ) in problems


def test_a_course_is_free_unless_its_file_says_otherwise(root: Path) -> None:
    assert not load_courses(root)[0].needs_premium

    _edit(
        root / "beginner" / "course.yaml",
        "position: 1",
        "position: 1\nneeds_premium: true",
    )

    assert load_courses(root)[0].needs_premium


@pytest.mark.parametrize(
    ("old", "new", "problem"),
    [
        ("[white-cross]", "[white-cross, yellow-cross]", '"yellow-cross.yaml" is miss'),
        ("[white-cross]", "[]", "white-cross.yaml: not listed in course.yaml"),
        ("[white-cross]", "[white-cross, white-cross]", "is listed twice"),
        ("[white-cross]", "[../white-cross]", "sections.0.lessons.0"),
        ("position: 1", "position: 1\npositon: 2", "positon"),
        ("position: 1", "position: 1\nposition: 2", '"position" is repeated'),
        ("position: 1", "position: [", "not valid YAML"),
        ("BEGINNER", "EXPERT", "skill_level"),
        ("PUBLISHED", "LIVE", "status"),
        ("position: 1", "position: 1\nneeds_premium: maybe", "needs_premium"),
    ],
)
def test_mistakes_in_the_course_file_are_reported(
    root: Path, old: str, new: str, problem: str
) -> None:
    _edit(root / "beginner" / "course.yaml", old, new)

    assert problem in _problems(root)


@pytest.mark.parametrize(
    ("old", "new", "problem"),
    [
        ("notation:", "notatoin:", "content.blocks.0.moves.notatoin"),
        ("objective:", "objectiv:", "content.objectiv"),
        ("version: 1", "version: 2", "content.version"),
        ("type: moves", "type: video", "content.blocks.0"),
        ("description: One round.", "description: 5", "blocks.0.moves.description"),
        ("description: One round.", "description: ''", "description is empty"),
    ],
)
def test_mistakes_in_the_lesson_content_are_reported(
    root: Path, old: str, new: str, problem: str
) -> None:
    _edit(root / "beginner" / "white-cross.yaml", old, new)

    assert problem in _problems(root)


def test_whitespace_around_text_is_removed(root: Path) -> None:
    # A folded YAML text without the "-" in ">-" ends with a line break.
    _edit(
        root / "beginner" / "white-cross.yaml",
        "objective: Build a white cross.",
        "objective: >\n    Build a white cross.",
    )

    (loaded,) = load_courses(root)

    content = loaded.sections[0].lessons[0].content
    assert content.objective == "Build a white cross."


def test_course_folder_without_a_course_file_is_reported(root: Path) -> None:
    (root / "advanced").mkdir()

    assert "advanced/course.yaml: the file is missing" in _problems(root)


def test_file_with_the_other_yaml_extension_is_reported(root: Path) -> None:
    # Next to white-cross.yaml it would otherwise replace that lesson or be
    # ignored, and both would go unnoticed.
    _write_lesson(root / "beginner" / "white-cross.yml")

    assert "beginner/white-cross.yml: use the extension .yaml" in _problems(root)


def test_missing_content_folder_is_reported(tmp_path: Path) -> None:
    assert "does not exist" in _problems(tmp_path / "nowhere")


def test_check_option_reports_problems_without_importing(
    root: Path,
    monkeypatch: pytest.MonkeyPatch,
    capsys: pytest.CaptureFixture[str],
) -> None:
    monkeypatch.setattr(import_courses, "COURSE_CONTENT_ROOT", root)
    assert import_courses.main(["--check"]) == 0

    _write_lesson(root / "beginner" / "unlisted.yaml")
    # Without --check too: invalid files must fail before the database is used.
    assert import_courses.main([]) == 1
    assert "unlisted.yaml: not listed" in capsys.readouterr().err
