from collections.abc import Awaitable, Callable, Iterator
from contextlib import contextmanager
from typing import Annotated
from uuid import UUID

import structlog
from fastapi import APIRouter, Depends, HTTPException, status

from src.modules.content_management.application.course_editor import CourseEditor
from src.modules.content_management.application.exceptions import (
    ContentConflictError,
    ContentNotFoundError,
)
from src.modules.content_management.presentation.schemas import (
    AdminCourseListResponse,
    AdminCourseOutlineResponse,
    AdminCourseResponse,
    AdminLessonResponse,
    ChangeLessonRequest,
    CourseRequest,
    LessonRequest,
    OrderRequest,
    PublishCourseRequest,
    SectionRequest,
)
from src.modules.learning.domain import PublicationStatus
from src.shared.domain import UserId

type AdminIdDependency = Callable[..., Awaitable[UserId]]
type CourseEditorDependency = Callable[..., Awaitable[CourseEditor]]

security_logger = structlog.get_logger("security")


def build_router(
    admin_id: AdminIdDependency, course_editor: CourseEditorDependency
) -> APIRouter:
    """Build the routes with which administrators manage the courses.

    The composition root passes in the check of the role, because only it may
    connect this module to Identity. Every route depends on it.
    """
    router = APIRouter(prefix="/admin", tags=["admin"])

    async def editing(
        user_id: Annotated[UserId, Depends(admin_id)],
        editor: Annotated[CourseEditor, Depends(course_editor)],
    ) -> _Editing:
        return _Editing(user_id, editor)

    type Editing = Annotated[_Editing, Depends(editing)]

    @router.get("/courses", description="Every course, also drafts and archived ones.")
    async def list_courses(edit: Editing) -> AdminCourseListResponse:
        return AdminCourseListResponse(
            items=[
                AdminCourseResponse.from_course(item)
                for item in await edit.editor.list_courses()
            ]
        )

    @router.post(
        "/courses",
        status_code=status.HTTP_201_CREATED,
        description="Add a draft behind the other courses.",
    )
    async def create_course(
        body: CourseRequest, edit: Editing
    ) -> AdminCourseOutlineResponse:
        with edit.change("create_course") as record:
            course = await edit.editor.create_course(body.to_details())
            record(course.course.id)
        return AdminCourseOutlineResponse.from_course(course)

    @router.get("/courses/{course_id}")
    async def get_course(course_id: UUID, edit: Editing) -> AdminCourseOutlineResponse:
        with _http_errors():
            course = await edit.editor.get_course(course_id)
        return AdminCourseOutlineResponse.from_course(course)

    @router.put("/courses/{course_id}")
    async def change_course(
        course_id: UUID, body: CourseRequest, edit: Editing
    ) -> AdminCourseOutlineResponse:
        with edit.change("change_course", course_id):
            course = await edit.editor.change_course(course_id, body.to_details())
        return AdminCourseOutlineResponse.from_course(course)

    @router.delete(
        "/courses/{course_id}",
        status_code=status.HTTP_204_NO_CONTENT,
        responses={409: {"description": "Some of it was published once."}},
    )
    async def delete_course(course_id: UUID, edit: Editing) -> None:
        with edit.change("delete_course", course_id):
            await edit.editor.delete_course(course_id)

    @router.post(
        "/courses/{course_id}/publish",
        responses={409: {"description": "No lesson of it would be published."}},
    )
    async def publish_course(
        course_id: UUID, body: PublishCourseRequest, edit: Editing
    ) -> AdminCourseOutlineResponse:
        with edit.change("publish_course", course_id):
            course = await edit.editor.set_course_status(
                course_id, PublicationStatus.PUBLISHED, with_lessons=body.with_lessons
            )
        return AdminCourseOutlineResponse.from_course(course)

    @router.post(
        "/courses/{course_id}/unpublish",
        description="Make it a draft again. Its lessons keep their status.",
    )
    async def unpublish_course(
        course_id: UUID, edit: Editing
    ) -> AdminCourseOutlineResponse:
        with edit.change("unpublish_course", course_id):
            course = await edit.editor.set_course_status(
                course_id, PublicationStatus.DRAFT
            )
        return AdminCourseOutlineResponse.from_course(course)

    @router.post(
        "/courses/{course_id}/archive",
        description="Withdraw it for good. Its lessons keep their status.",
    )
    async def archive_course(
        course_id: UUID, edit: Editing
    ) -> AdminCourseOutlineResponse:
        with edit.change("archive_course", course_id):
            course = await edit.editor.set_course_status(
                course_id, PublicationStatus.ARCHIVED
            )
        return AdminCourseOutlineResponse.from_course(course)

    @router.post("/courses/{course_id}/sections", status_code=status.HTTP_201_CREATED)
    async def create_section(
        course_id: UUID, body: SectionRequest, edit: Editing
    ) -> AdminCourseOutlineResponse:
        with edit.change("create_section", course_id):
            course = await edit.editor.create_section(course_id, body.to_details())
        return AdminCourseOutlineResponse.from_course(course)

    @router.put(
        "/courses/{course_id}/sections/order",
        responses={409: {"description": "Not exactly the sections of the course."}},
    )
    async def order_sections(
        course_id: UUID, body: OrderRequest, edit: Editing
    ) -> AdminCourseOutlineResponse:
        with edit.change("order_sections", course_id):
            course = await edit.editor.order_sections(course_id, body.ids)
        return AdminCourseOutlineResponse.from_course(course)

    @router.put("/sections/{section_id}")
    async def change_section(
        section_id: UUID, body: SectionRequest, edit: Editing
    ) -> AdminCourseOutlineResponse:
        with edit.change("change_section", section_id):
            course = await edit.editor.change_section(section_id, body.to_details())
        return AdminCourseOutlineResponse.from_course(course)

    @router.delete(
        "/sections/{section_id}",
        description="Delete it with the drafts in it.",
        responses={409: {"description": "A lesson in it was published once."}},
    )
    async def delete_section(
        section_id: UUID, edit: Editing
    ) -> AdminCourseOutlineResponse:
        with edit.change("delete_section", section_id):
            course = await edit.editor.delete_section(section_id)
        return AdminCourseOutlineResponse.from_course(course)

    @router.put(
        "/sections/{section_id}/lessons/order",
        description=(
            "Put the lessons of the section in order. A lesson of another section "
            "of the course moves here when its id is among them."
        ),
        responses={
            409: {
                "description": (
                    "A lesson of the section is missing, or one is not in the course."
                )
            }
        },
    )
    async def order_lessons(
        section_id: UUID, body: OrderRequest, edit: Editing
    ) -> AdminCourseOutlineResponse:
        with edit.change("order_lessons", section_id):
            course = await edit.editor.order_lessons(section_id, body.ids)
        return AdminCourseOutlineResponse.from_course(course)

    @router.post(
        "/sections/{section_id}/lessons",
        status_code=status.HTTP_201_CREATED,
        description="Add a draft behind the other lessons of the section.",
    )
    async def create_lesson(
        section_id: UUID, body: LessonRequest, edit: Editing
    ) -> AdminLessonResponse:
        with edit.change("create_lesson") as record:
            lesson = await edit.editor.create_lesson(section_id, body.to_details())
            record(lesson.lesson.id)
        return AdminLessonResponse.from_managed(lesson)

    @router.get("/lessons/{lesson_id}")
    async def get_lesson(lesson_id: UUID, edit: Editing) -> AdminLessonResponse:
        with _http_errors():
            lesson = await edit.editor.get_lesson(lesson_id)
        return AdminLessonResponse.from_managed(lesson)

    @router.put(
        "/lessons/{lesson_id}",
        responses={409: {"description": "The lesson has changed since `based_on`."}},
    )
    async def change_lesson(
        lesson_id: UUID, body: ChangeLessonRequest, edit: Editing
    ) -> AdminLessonResponse:
        with edit.change("change_lesson", lesson_id):
            lesson = await edit.editor.change_lesson(
                lesson_id, body.to_details(), based_on=body.based_on
            )
        return AdminLessonResponse.from_managed(lesson)

    @router.delete(
        "/lessons/{lesson_id}",
        responses={409: {"description": "The lesson was published once."}},
    )
    async def delete_lesson(
        lesson_id: UUID, edit: Editing
    ) -> AdminCourseOutlineResponse:
        with edit.change("delete_lesson", lesson_id):
            course = await edit.editor.delete_lesson(lesson_id)
        return AdminCourseOutlineResponse.from_course(course)

    @router.post(
        "/lessons/{lesson_id}/publish",
        responses={409: {"description": "Its course is not published."}},
    )
    async def publish_lesson(lesson_id: UUID, edit: Editing) -> AdminLessonResponse:
        with edit.change("publish_lesson", lesson_id):
            lesson = await edit.editor.set_lesson_status(
                lesson_id, PublicationStatus.PUBLISHED
            )
        return AdminLessonResponse.from_managed(lesson)

    only_published = "It is the only published lesson of a published course."

    @router.post(
        "/lessons/{lesson_id}/unpublish",
        description="Make it a draft again.",
        responses={409: {"description": only_published}},
    )
    async def unpublish_lesson(lesson_id: UUID, edit: Editing) -> AdminLessonResponse:
        with edit.change("unpublish_lesson", lesson_id):
            lesson = await edit.editor.set_lesson_status(
                lesson_id, PublicationStatus.DRAFT
            )
        return AdminLessonResponse.from_managed(lesson)

    @router.post(
        "/lessons/{lesson_id}/archive",
        responses={409: {"description": only_published}},
    )
    async def archive_lesson(lesson_id: UUID, edit: Editing) -> AdminLessonResponse:
        with edit.change("archive_lesson", lesson_id):
            lesson = await edit.editor.set_lesson_status(
                lesson_id, PublicationStatus.ARCHIVED
            )
        return AdminLessonResponse.from_managed(lesson)

    return router


class _Editing:
    """The editor together with who uses it, so that every change is recorded."""

    def __init__(self, user_id: UserId, editor: CourseEditor) -> None:
        self.editor = editor
        self._user_id = user_id

    @contextmanager
    def change(
        self, action: str, content_id: UUID | None = None
    ) -> Iterator[Callable[[UUID], None]]:
        """Run a change and log it. A new item tells its id to the given function."""
        changed = content_id

        def record(created_id: UUID) -> None:
            nonlocal changed
            changed = created_id

        with _http_errors():
            yield record
        security_logger.info(
            "admin_content_changed",
            action=action,
            content_id=str(changed),
            user_id=str(self._user_id.value),
        )


@contextmanager
def _http_errors() -> Iterator[None]:
    try:
        yield
    except ContentNotFoundError:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND) from None
    except ContentConflictError:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT) from None
