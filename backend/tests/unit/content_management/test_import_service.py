import asyncio
from collections.abc import AsyncIterator, Sequence
from contextlib import asynccontextmanager
from dataclasses import replace
from datetime import UTC, datetime, timedelta

import pytest

from src.modules.content_management.application.course_content import AuthoredCourse
from src.modules.content_management.application.exceptions import (
    InvalidCourseFilesError,
)
from src.modules.content_management.application.import_service import (
    CourseImportService,
    ImportReport,
)
from src.modules.learning.domain import (
    Course,
    CourseSection,
    Lesson,
    PublicationStatus,
)
from tests.unit.content_management.builders import course, lesson, section

START = datetime(2026, 1, 1, tzinfo=UTC)


class InMemoryContent:
    def __init__(self) -> None:
        self.courses: dict[object, Course] = {}
        self.sections: dict[object, CourseSection] = {}
        self.lessons: dict[object, Lesson] = {}
        self.locked = False

    async def lock(self) -> None:
        self.locked = True

    async def list_courses(self) -> list[Course]:
        assert self.locked, "content was read before taking the lock"
        return list(self.courses.values())

    async def list_sections(self) -> list[CourseSection]:
        return list(self.sections.values())

    async def list_lessons(self) -> list[Lesson]:
        return list(self.lessons.values())

    async def save_courses(self, courses: Sequence[Course]) -> None:
        self.courses |= {item.id: item for item in courses}

    async def save_sections(self, sections: Sequence[CourseSection]) -> None:
        self.sections |= {item.id: item for item in sections}

    async def save_lessons(self, lessons: Sequence[Lesson]) -> None:
        self.lessons |= {item.id: item for item in lessons}


class InMemoryUnitOfWork:
    def __init__(self) -> None:
        self.content = InMemoryContent()

    @asynccontextmanager
    async def transaction(self) -> AsyncIterator[InMemoryUnitOfWork]:
        yield self


class Importer:
    """Runs imports one day apart against the same in-memory content."""

    def __init__(self) -> None:
        self.time = START
        uow = InMemoryUnitOfWork()
        self.content = uow.content
        self._service = CourseImportService(uow, self)

    def now(self) -> datetime:
        return self.time

    def run(self, *courses: AuthoredCourse) -> ImportReport:
        report = asyncio.run(self._service.import_courses(courses))
        self.time += timedelta(days=1)
        return report


@pytest.fixture
def importer() -> Importer:
    return Importer()


def test_first_import_creates_everything_in_the_authored_order(
    importer: Importer,
) -> None:
    first, second = lesson("Notation"), lesson("White cross")
    authored = course(section(first), section(second, title="Second layer"))

    report = importer.run(authored)

    assert len(report.created) == 5
    assert (report.updated, report.archived, report.unchanged) == ([], [], 0)
    assert [item.position for item in importer.content.sections.values()] == [1, 2]
    stored = importer.content.lessons[first.id]
    assert stored.section_id == authored.sections[0].id
    assert stored.created_at == stored.updated_at == stored.published_at == START


def test_repeated_import_changes_nothing(importer: Importer) -> None:
    authored = course(section(lesson()))
    importer.run(authored)
    before = dict(importer.content.lessons)

    report = importer.run(authored)

    assert (report.created, report.updated, report.archived) == ([], [], [])
    assert report.unchanged == 3
    assert importer.content.lessons == before


def test_changed_lesson_keeps_its_identity_and_publication_time(
    importer: Importer,
) -> None:
    original = lesson(text="Old text.")
    group = section(original)
    authored = course(group)
    importer.run(authored)

    changed = lesson("Moves", lesson_id=original.id, text="New text.")
    report = importer.run(
        replace(authored, sections=(replace(group, lessons=(changed,)),))
    )

    assert report.updated == ['lesson "Moves"']
    stored = importer.content.lessons[original.id]
    assert stored.content == changed.content
    assert stored.created_at == stored.published_at == START
    assert stored.updated_at == START + timedelta(days=1)


def test_lesson_moved_to_another_section_stays_the_same_lesson(
    importer: Importer,
) -> None:
    moved = lesson()
    source, target = section(moved), section(lesson("White cross"))
    authored = course(source, target)
    importer.run(authored)

    importer.run(
        replace(
            authored,
            sections=(
                replace(source, lessons=()),
                replace(target, lessons=(*target.lessons, moved)),
            ),
        )
    )

    stored = importer.content.lessons[moved.id]
    assert (stored.section_id, stored.position) == (target.id, 2)
    assert stored.status is PublicationStatus.PUBLISHED


def test_removed_lesson_is_archived_once_and_restored_under_the_same_id(
    importer: Importer,
) -> None:
    kept, removed = lesson("Notation"), lesson("White cross")
    group = section(kept, removed)
    authored = course(group)
    without = replace(authored, sections=(replace(group, lessons=(kept,)),))
    importer.run(authored)

    assert importer.run(without).archived == ['lesson "White cross"']
    assert importer.content.lessons[removed.id].status is PublicationStatus.ARCHIVED
    assert importer.run(without).archived == []

    importer.run(authored)
    restored = importer.content.lessons[removed.id]
    assert restored.status is PublicationStatus.PUBLISHED
    assert restored.created_at == START
    assert restored.published_at == START + timedelta(days=3)


def test_removed_section_archives_its_lessons_but_stays_stored(
    importer: Importer,
) -> None:
    removed = section(lesson("White cross"))
    authored = course(section(lesson()), removed)
    importer.run(authored)

    report = importer.run(replace(authored, sections=authored.sections[:1]))

    assert report.archived == ['lesson "White cross"']
    assert removed.id in importer.content.sections


def test_removed_course_is_archived_with_its_lessons(importer: Importer) -> None:
    removed = course(section(lesson("Old lesson")), title="Old", position=2)
    kept = course(section(lesson()))
    importer.run(kept, removed)

    report = importer.run(kept)

    assert report.archived == ['course "Old"', 'lesson "Old lesson"']
    assert importer.content.courses[removed.id].status is PublicationStatus.ARCHIVED


def test_draft_gets_its_publication_time_when_it_is_published(
    importer: Importer,
) -> None:
    draft = lesson(status=PublicationStatus.DRAFT)
    group = section(draft)
    authored = course(group)
    importer.run(authored)
    assert importer.content.lessons[draft.id].published_at is None

    published = replace(draft, status=PublicationStatus.PUBLISHED)
    importer.run(replace(authored, sections=(replace(group, lessons=(published,)),)))

    stored = importer.content.lessons[draft.id]
    assert stored.published_at == START + timedelta(days=1)


SHARED = lesson()


@pytest.mark.parametrize(
    ("courses", "problem"),
    [
        ((), "refusing to archive"),
        ((course(section(SHARED, SHARED)),), "is used 2 times"),
        ((course(), course(title="Other")), "2 courses have the position 1"),
        (
            (course(section(lesson()), status=PublicationStatus.DRAFT),),
            "is PUBLISHED, but its course",
        ),
    ],
)
def test_inconsistent_content_is_rejected_without_writing(
    importer: Importer, courses: tuple[AuthoredCourse, ...], problem: str
) -> None:
    with pytest.raises(InvalidCourseFilesError, match=problem):
        importer.run(*courses)

    assert importer.content.courses == {}
