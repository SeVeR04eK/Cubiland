"""Reads course content from YAML files (see backend/content/README.md)."""

from pathlib import Path
from typing import Annotated, Any, Literal

import yaml
from pydantic import (
    UUID4,
    BaseModel,
    ConfigDict,
    Field,
    PlainValidator,
    StringConstraints,
    ValidationError,
)

from src.modules.content_management.application.course_content import (
    AuthoredCourse,
    AuthoredLesson,
    AuthoredSection,
)
from src.modules.content_management.application.exceptions import (
    InvalidCourseFilesError,
)
from src.modules.learning.domain import (
    MAX_DESCRIPTION_LENGTH,
    MAX_PUZZLE_LENGTH,
    MAX_TITLE_LENGTH,
    LessonContent,
    PublicationStatus,
    SkillLevel,
)
from src.modules.learning.domain.lesson_content import ContentBlock

COURSE_FILE = "course.yaml"

_Title = Annotated[
    str,
    StringConstraints(
        strip_whitespace=True,
        min_length=1,
        max_length=MAX_TITLE_LENGTH,
        pattern=r"^[^\x00]*$",
    ),
]
_Description = Annotated[
    str,
    StringConstraints(
        strip_whitespace=True,
        min_length=1,
        max_length=MAX_DESCRIPTION_LENGTH,
        pattern=r"^[^\x00]*$",
    ),
]
_Puzzle = Annotated[
    str,
    StringConstraints(
        strip_whitespace=True,
        min_length=1,
        max_length=MAX_PUZZLE_LENGTH,
        pattern=r"^[^\x00]*$",
    ),
]
# The name of a lesson file without its extension. The pattern also keeps the
# reference inside the course's own folder.
_LessonName = Annotated[str, StringConstraints(pattern=r"^[a-z0-9]+(?:-[a-z0-9]+)*$")]


class _FileModel(BaseModel):
    # A misspelt field must fail instead of being ignored. Pydantic applies this
    # configuration to the domain's content dataclasses inside a lesson, too.
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


class _SectionEntry(_FileModel):
    id: UUID4
    title: _Title
    description: _Description | None = None
    lessons: list[_LessonName]


class _CourseFile(_FileModel):
    id: UUID4
    title: _Title
    description: _Description
    puzzle: _Puzzle
    skill_level: SkillLevel
    status: PublicationStatus
    # Bounded by the INTEGER column.
    position: int = Field(ge=1, le=2**31 - 1)
    needs_premium: bool = False
    sections: list[_SectionEntry]


class _ContentEntry(_FileModel):
    version: Literal[1]
    objective: str
    # The discriminator makes Pydantic check a block only against its own type.
    # Without it, one mistake would be reported once for every block type.
    blocks: tuple[Annotated[ContentBlock, Field(discriminator="type")], ...]


def _lesson_content(value: Any) -> LessonContent:
    entry = _ContentEntry.model_validate(value)
    return LessonContent(
        version=entry.version, objective=entry.objective, blocks=entry.blocks
    )


class _LessonFile(_FileModel):
    id: UUID4
    title: _Title
    status: PublicationStatus
    content: Annotated[LessonContent, PlainValidator(_lesson_content)]


class _UniqueKeyLoader(yaml.SafeLoader):
    """SafeLoader that rejects a repeated key instead of keeping the last one."""

    def construct_mapping(
        self, node: yaml.MappingNode, deep: bool = False
    ) -> dict[Any, Any]:
        seen: set[Any] = set()
        for key_node, _ in node.value:
            key = self.construct_object(key_node, deep=True)
            if isinstance(key, str):
                if key in seen:
                    raise yaml.constructor.ConstructorError(
                        None, None, f'the key "{key}" is repeated', key_node.start_mark
                    )
                seen.add(key)
        return super().construct_mapping(node, deep=deep)


def load_courses(root: Path) -> list[AuthoredCourse]:
    """Read every course folder in ``root``.

    Raises InvalidCourseFilesError with the problems of all files together.
    """
    if not root.is_dir():
        raise InvalidCourseFilesError([f"The content folder {root} does not exist."])
    problems: list[str] = []
    courses = [
        _load_course(folder, problems)
        for folder in sorted(root.iterdir())
        if folder.is_dir()
    ]
    if problems:
        raise InvalidCourseFilesError(problems)
    return [course for course in courses if course is not None]


def _load_course(folder: Path, problems: list[str]) -> AuthoredCourse | None:
    # Read all lesson files first, so a mistake in course.yaml does not hide
    # the mistakes in them.
    lesson_paths = {
        path.stem: path
        for path in sorted(folder.iterdir())
        if path.suffix == ".yaml" and path.name != COURSE_FILE
    }
    # Only one extension is read, so that two files cannot share a lesson name.
    # Reporting the other one keeps it from being overlooked.
    problems += [
        f"{folder.name}/{path.name}: use the extension .yaml."
        for path in sorted(folder.glob("*.yml"))
    ]
    lessons = {
        name: _read(path, _LessonFile, problems) for name, path in lesson_paths.items()
    }
    course = _read(folder / COURSE_FILE, _CourseFile, problems)
    if course is None:
        return None

    label = f"{folder.name}/{COURSE_FILE}"
    listed: set[str] = set()
    for section in course.sections:
        for name in section.lessons:
            if name in listed:
                problems.append(f'{label}: the lesson "{name}" is listed twice.')
            elif name not in lessons:
                problems.append(f'{label}: the lesson file "{name}.yaml" is missing.')
            listed.add(name)
    # An unlisted lesson would silently be archived by the import.
    problems += [
        f"{folder.name}/{lesson_paths[name].name}: not listed in {COURSE_FILE}."
        for name in lessons
        if name not in listed
    ]

    return AuthoredCourse(
        id=course.id,
        title=course.title,
        description=course.description,
        puzzle=course.puzzle,
        skill_level=course.skill_level,
        status=course.status,
        position=course.position,
        needs_premium=course.needs_premium,
        sections=tuple(
            AuthoredSection(
                id=section.id,
                title=section.title,
                description=section.description,
                lessons=tuple(
                    AuthoredLesson(
                        id=lesson.id,
                        title=lesson.title,
                        status=lesson.status,
                        content=lesson.content,
                    )
                    for lesson in map(lessons.get, section.lessons)
                    # Missing or invalid files are already in ``problems``.
                    if lesson is not None
                ),
            )
            for section in course.sections
        ),
    )


def _read[T: BaseModel](path: Path, schema: type[T], problems: list[str]) -> T | None:
    label = f"{path.parent.name}/{path.name}"
    try:
        data = yaml.load(path.read_text(encoding="utf-8"), Loader=_UniqueKeyLoader)
        return schema.model_validate(data)
    except FileNotFoundError:
        problems.append(f"{label}: the file is missing.")
    except (yaml.YAMLError, UnicodeDecodeError) as error:
        problems.append(f"{label}: not valid YAML: {error}")
    except ValidationError as error:
        problems += [
            f"{label}: {'.'.join(map(str, item['loc'])) or 'file'}: {item['msg']}"
            for item in error.errors()
        ]
    return None
