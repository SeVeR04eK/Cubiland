from uuid import UUID

from src.modules.learning.application.catalogue import (
    CourseCatalogue,
    CoursePage,
    PublishedCourse,
    PublishedLesson,
    PublishedLessonSummary,
    PublishedSection,
)
from src.modules.learning.application.exceptions import ContentNotAvailableError


class CourseService:
    """Serves published courses, sections and lessons to any visitor."""

    def __init__(self, catalogue: CourseCatalogue) -> None:
        self._catalogue = catalogue

    async def list_courses(self, *, limit: int, offset: int) -> CoursePage:
        return await self._catalogue.list_courses(limit=limit, offset=offset)

    async def get_course(self, course_id: UUID) -> PublishedCourse:
        course = await self._catalogue.get_course(course_id)
        if course is None:
            raise ContentNotAvailableError()
        return course

    async def list_sections(self, course_id: UUID) -> list[PublishedSection]:
        # A published course may still have no visible sections, which is an
        # empty list; an unpublished one must look like a missing one.
        await self.get_course(course_id)
        return await self._catalogue.list_sections(course_id)

    async def list_section_lessons(
        self, section_id: UUID
    ) -> list[PublishedLessonSummary]:
        lessons = await self._catalogue.list_section_lessons(section_id)
        if not lessons:
            # A section without visible lessons is itself not visible.
            raise ContentNotAvailableError()
        return lessons

    async def get_lesson(self, lesson_id: UUID) -> PublishedLesson:
        lesson = await self._catalogue.get_lesson(lesson_id)
        if lesson is None:
            raise ContentNotAvailableError()
        return lesson
