from dataclasses import dataclass
from uuid import UUID

from src.modules.learning.application.exceptions import ContentNotAvailableError
from src.modules.learning.domain import (
    Course,
    CourseSection,
    Lesson,
    PublishedCourseRepository,
)


@dataclass(frozen=True, slots=True)
class CourseOverview:
    course: Course
    lesson_count: int


@dataclass(frozen=True, slots=True)
class CoursePage:
    items: list[CourseOverview]
    total: int


@dataclass(frozen=True, slots=True)
class SectionOutline:
    section: CourseSection
    lessons: list[Lesson]


@dataclass(frozen=True, slots=True)
class LessonInCourse:
    lesson: Lesson
    course_id: UUID


class CourseService:
    """Serves published courses, sections and lessons to any visitor."""

    def __init__(self, courses: PublishedCourseRepository) -> None:
        self._courses = courses

    async def list_courses(self, *, limit: int, offset: int) -> CoursePage:
        courses = await self._courses.list_courses(limit=limit, offset=offset)
        counts = await self._courses.count_lessons([course.id for course in courses])
        return CoursePage(
            items=[
                CourseOverview(course, counts.get(course.id, 0)) for course in courses
            ],
            total=await self._courses.count_courses(),
        )

    async def get_course(self, course_id: UUID) -> CourseOverview:
        course = await self._courses.get_course(course_id)
        if course is None:
            raise ContentNotAvailableError()
        counts = await self._courses.count_lessons([course.id])
        return CourseOverview(course, counts.get(course.id, 0))

    async def list_sections(self, course_id: UUID) -> list[SectionOutline]:
        # A published course may still have no visible sections, which is an
        # empty list; an unpublished one must look like a missing one.
        if await self._courses.get_course(course_id) is None:
            raise ContentNotAvailableError()
        sections = await self._courses.list_sections(course_id)
        lessons = await self._courses.list_lessons([section.id for section in sections])
        return [
            SectionOutline(
                section,
                [lesson for lesson in lessons if lesson.section_id == section.id],
            )
            for section in sections
        ]

    async def list_section_lessons(self, section_id: UUID) -> list[Lesson]:
        if await self._courses.get_section(section_id) is None:
            raise ContentNotAvailableError()
        return await self._courses.list_lessons([section_id])

    async def get_lesson(self, lesson_id: UUID) -> LessonInCourse:
        lesson = await self._courses.get_lesson(lesson_id)
        if lesson is None:
            raise ContentNotAvailableError()
        section = await self._courses.get_section(lesson.section_id)
        if section is None:
            # The lesson was withdrawn between the two reads.
            raise ContentNotAvailableError()
        return LessonInCourse(lesson, section.course_id)
