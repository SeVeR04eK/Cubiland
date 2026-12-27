import asyncio
from collections.abc import Awaitable, Callable
from datetime import UTC, datetime, timedelta
from uuid import UUID, uuid4

import pytest

from src.modules.content_management.application.course_editor import (
    CourseDetails,
    CourseEditor,
    LessonDetails,
    ManagedCourse,
    SectionDetails,
)
from src.modules.content_management.application.exceptions import (
    ContentConflictError,
    ContentNotFoundError,
)
from src.modules.content_management.application.import_service import (
    CourseImportService,
)
from src.modules.learning.domain import CourseSource, PublicationStatus, SkillLevel
from tests.unit.content_management.builders import content, course, lesson, section
from tests.unit.content_management.fakes import InMemoryUnitOfWork

DRAFT = PublicationStatus.DRAFT
PUBLISHED = PublicationStatus.PUBLISHED
ARCHIVED = PublicationStatus.ARCHIVED

START = datetime(2026, 1, 1, tzinfo=UTC)
DETAILS = CourseDetails(
    title="Blindfolded",
    description="Solve the cube without looking.",
    puzzle="3×3×3",
    skill_level=SkillLevel.ADVANCED,
    needs_premium=True,
)


class Panel:
    """Runs changes one minute apart on the imported course of the files."""

    def __init__(self) -> None:
        self.time = START
        self.uow = InMemoryUnitOfWork()
        self.editor = CourseEditor(self.uow, self)
        self.notation, self.cross = lesson("Notation"), lesson("Cross")
        self.corners = lesson("Corners", status=DRAFT)
        self.first = section(self.notation, self.cross, title="First")
        self.second = section(self.corners, title="Second")
        self.course = course(self.first, self.second)
        importer = CourseImportService(self.uow, self)
        self.run(lambda _: importer.import_courses([self.course]))

    def now(self) -> datetime:
        return self.time

    def run[T](self, change: Callable[[CourseEditor], Awaitable[T]]) -> T:
        async def run() -> T:
            return await change(self.editor)

        self.time += timedelta(minutes=1)
        return asyncio.run(run())

    def stored(self, course_id: UUID | None = None) -> ManagedCourse:
        return self.run(lambda editor: editor.get_course(course_id or self.course.id))

    def outline(self) -> dict[str, list[str]]:
        return {
            item.section.title: [each.title for each in item.lessons]
            for item in self.stored().sections
        }

    def new_draft(self) -> UUID:
        """A course with one section and one lesson that nobody has published."""
        created = self.run(lambda editor: editor.create_course(DETAILS))
        id_ = created.course.id
        filled = self.run(
            lambda editor: editor.create_section(
                id_, SectionDetails(title="Memo", description=None)
            )
        )
        self.run(
            lambda editor: editor.create_lesson(
                filled.sections[0].section.id,
                LessonDetails(title="Letters", content=content()),
            )
        )
        return id_


@pytest.fixture
def panel() -> Panel:
    return Panel()


def test_new_course_is_a_draft_behind_the_others(panel: Panel) -> None:
    created = panel.run(lambda editor: editor.create_course(DETAILS)).course

    assert (created.status, created.published_at) == (DRAFT, None)
    assert created.source is CourseSource.PANEL
    assert [
        item.course.id for item in panel.run(lambda editor: editor.list_courses())
    ] == [panel.course.id, created.id]


def test_changed_course_belongs_to_the_panel(panel: Panel) -> None:
    changed = panel.run(lambda editor: editor.change_course(panel.course.id, DETAILS))

    assert changed.course.title == "Blindfolded"
    assert changed.course.needs_premium
    assert changed.course.source is CourseSource.PANEL
    assert changed.course.updated_at == panel.time


def test_saving_without_a_change_leaves_the_course_to_the_files(panel: Panel) -> None:
    same = CourseDetails(
        title=panel.course.title,
        description=panel.course.description,
        puzzle=panel.course.puzzle,
        skill_level=panel.course.skill_level,
        needs_premium=panel.course.needs_premium,
    )
    panel.run(lambda editor: editor.change_course(panel.course.id, same))
    panel.run(
        lambda editor: editor.order_sections(
            panel.course.id, [panel.first.id, panel.second.id]
        )
    )
    panel.run(
        lambda editor: editor.order_lessons(
            panel.first.id, [panel.notation.id, panel.cross.id]
        )
    )
    panel.run(lambda editor: editor.set_course_status(panel.course.id, PUBLISHED))

    assert panel.stored().course.source is CourseSource.FILES


@pytest.mark.parametrize(
    "change",
    [
        lambda panel, editor: editor.create_section(
            panel.course.id, SectionDetails(title="Third", description=None)
        ),
        lambda panel, editor: editor.change_section(
            panel.first.id, SectionDetails(title="Changed", description=None)
        ),
        lambda panel, editor: editor.order_sections(
            panel.course.id, [panel.second.id, panel.first.id]
        ),
        lambda panel, editor: editor.delete_section(panel.second.id),
        lambda panel, editor: editor.create_lesson(
            panel.first.id, LessonDetails(title="New", content=content())
        ),
        lambda panel, editor: editor.set_lesson_status(panel.corners.id, PUBLISHED),
        lambda panel, editor: editor.delete_lesson(panel.corners.id),
    ],
)
def test_change_of_what_is_in_a_course_is_one_of_the_course(
    panel: Panel, change: Callable[[Panel, CourseEditor], Awaitable[object]]
) -> None:
    panel.run(lambda editor: change(panel, editor))
    changed_at = panel.time

    stored = panel.stored().course
    assert (stored.source, stored.updated_at) == (CourseSource.PANEL, changed_at)


def test_course_without_a_published_lesson_cannot_be_published(panel: Panel) -> None:
    id_ = panel.new_draft()

    with pytest.raises(ContentConflictError):
        panel.run(lambda editor: editor.set_course_status(id_, PUBLISHED))

    published = panel.run(
        lambda editor: editor.set_course_status(id_, PUBLISHED, with_lessons=True)
    )
    assert published.course.status is PUBLISHED
    assert published.course.published_at == panel.time
    assert [item.published_at for item in published.lessons] == [panel.time]


def test_publishing_a_course_leaves_its_drafts_alone_unless_asked(panel: Panel) -> None:
    id_ = panel.course.id
    panel.run(lambda editor: editor.set_course_status(id_, DRAFT))
    again = panel.run(lambda editor: editor.set_course_status(id_, PUBLISHED))

    # The lessons kept their status while the course was withdrawn.
    assert [item.status for item in again.lessons] == [PUBLISHED, PUBLISHED, DRAFT]


def test_lesson_is_published_only_in_a_published_course(panel: Panel) -> None:
    panel.run(lambda editor: editor.set_course_status(panel.course.id, ARCHIVED))
    with pytest.raises(ContentConflictError):
        panel.run(lambda editor: editor.set_lesson_status(panel.corners.id, PUBLISHED))

    panel.run(lambda editor: editor.set_course_status(panel.course.id, PUBLISHED))
    published = panel.run(
        lambda editor: editor.set_lesson_status(panel.corners.id, PUBLISHED)
    )
    assert published.lesson.published_at == panel.time


@pytest.mark.parametrize("status", [DRAFT, ARCHIVED])
def test_published_course_keeps_a_published_lesson(
    panel: Panel, status: PublicationStatus
) -> None:
    panel.run(lambda editor: editor.set_lesson_status(panel.cross.id, status))

    with pytest.raises(ContentConflictError):
        panel.run(lambda editor: editor.set_lesson_status(panel.notation.id, status))


def test_withdrawn_lesson_keeps_the_time_of_its_publication(panel: Panel) -> None:
    withdrawn = panel.run(
        lambda editor: editor.set_lesson_status(panel.cross.id, ARCHIVED)
    )

    assert withdrawn.lesson.published_at == START + timedelta(minutes=1)


def test_only_what_was_never_published_can_be_deleted(panel: Panel) -> None:
    for delete in (
        lambda editor: editor.delete_course(panel.course.id),
        lambda editor: editor.delete_section(panel.first.id),
        lambda editor: editor.delete_lesson(panel.notation.id),
    ):
        with pytest.raises(ContentConflictError):
            panel.run(delete)

    draft_id = panel.new_draft()
    panel.run(lambda editor: editor.delete_course(draft_id))
    panel.run(lambda editor: editor.delete_section(panel.second.id))

    assert panel.outline() == {"First": ["Notation", "Cross"]}
    assert len(panel.uow.content.courses) == len(panel.uow.content.sections) == 1
    assert len(panel.uow.content.lessons) == 2


def test_sections_are_put_in_order(panel: Panel) -> None:
    panel.run(
        lambda editor: editor.order_sections(
            panel.course.id, [panel.second.id, panel.first.id]
        )
    )

    assert list(panel.outline()) == ["Second", "First"]


def test_lessons_are_put_in_order_and_move_between_sections(panel: Panel) -> None:
    panel.run(
        lambda editor: editor.order_lessons(
            panel.second.id, [panel.cross.id, panel.corners.id]
        )
    )
    assert panel.outline() == {"First": ["Notation"], "Second": ["Cross", "Corners"]}

    panel.run(
        lambda editor: editor.order_lessons(
            panel.second.id, [panel.corners.id, panel.cross.id]
        )
    )
    assert panel.outline() == {"First": ["Notation"], "Second": ["Corners", "Cross"]}


def test_order_that_does_not_fit_what_is_stored_is_refused(panel: Panel) -> None:
    first, second = panel.first.id, panel.second.id
    notation, cross = panel.notation.id, panel.cross.id
    elsewhere = panel.stored(panel.new_draft()).lessons[0].id
    for ids in ([first], [first, first], [first, second, uuid4()]):
        with pytest.raises(ContentConflictError):
            panel.run(
                lambda editor, ids=ids: editor.order_sections(panel.course.id, ids)
            )
    for ids in ([notation], [notation, cross, cross], [notation, cross, elsewhere]):
        with pytest.raises(ContentConflictError):
            panel.run(lambda editor, ids=ids: editor.order_lessons(first, ids))


def test_text_that_changed_in_the_meantime_is_not_overwritten(panel: Panel) -> None:
    id_ = panel.notation.id
    before = panel.run(lambda editor: editor.get_lesson(id_)).lesson
    mine = LessonDetails(title="Notation", content=content("Mine."))
    theirs = LessonDetails(title="Notation", content=content("Theirs."))
    saved = panel.run(
        lambda editor: editor.change_lesson(id_, theirs, based_on=before.updated_at)
    )

    with pytest.raises(ContentConflictError):
        panel.run(
            lambda editor: editor.change_lesson(id_, mine, based_on=before.updated_at)
        )

    assert panel.run(lambda editor: editor.get_lesson(id_)) == saved
    assert saved.lesson.content == content("Theirs.")
    assert saved.lesson.status is PUBLISHED


def test_unknown_content_is_not_found(panel: Panel) -> None:
    unknown = uuid4()
    for change in (
        lambda editor: editor.get_course(unknown),
        lambda editor: editor.get_lesson(unknown),
        lambda editor: editor.change_course(unknown, DETAILS),
        lambda editor: editor.delete_section(unknown),
        lambda editor: editor.set_lesson_status(unknown, PUBLISHED),
    ):
        with pytest.raises(ContentNotFoundError):
            panel.run(change)
