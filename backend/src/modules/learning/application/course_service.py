from collections import defaultdict
from collections.abc import Sequence
from dataclasses import dataclass
from uuid import UUID

from src.modules.learning.application.exceptions import (
    ContentNotAvailableError,
    PremiumNeededError,
)
from src.modules.learning.domain import (
    Course,
    CourseSection,
    Lesson,
    LessonSummary,
    PublishedCourseRepository,
)
from src.modules.learning.domain.lesson_video import VideoPart, video_of


@dataclass(frozen=True, slots=True)
class CourseOverview:
    course: Course
    lesson_count: int


@dataclass(frozen=True, slots=True)
class SectionOutline:
    section: CourseSection
    lessons: list[LessonSummary]


@dataclass(frozen=True, slots=True)
class CourseOutline:
    course: Course
    sections: list[SectionOutline]

    @property
    def lesson_count(self) -> int:
        return sum(len(section.lessons) for section in self.sections)


@dataclass(frozen=True, slots=True)
class CoursePage:
    items: list[CourseOutline]
    total: int


@dataclass(frozen=True, slots=True)
class LessonInCourse:
    lesson: Lesson
    course_id: UUID


@dataclass(frozen=True, slots=True)
class LessonVideo:
    lesson: Lesson
    parts: tuple[VideoPart, ...]


class CourseService:
    """Serves published courses, sections and lessons to any visitor.

    Only the lessons themselves and their videos can need Premium, so that
    everyone sees what is in a course.
    """

    def __init__(self, courses: PublishedCourseRepository) -> None:
        self._courses = courses

    async def list_courses(self, *, limit: int, offset: int) -> CoursePage:
        courses = await self._courses.list_courses(limit=limit, offset=offset)
        sections: defaultdict[UUID, list[SectionOutline]] = defaultdict(list)
        for outline in await self._outline([course.id for course in courses]):
            sections[outline.section.course_id].append(outline)
        return CoursePage(
            items=[CourseOutline(course, sections[course.id]) for course in courses],
            total=await self._courses.count_courses(),
        )

    async def get_course(self, course_id: UUID) -> CourseOverview:
        course = await self._courses.get_course(course_id)
        if course is None:
            raise ContentNotAvailableError()
        return CourseOverview(course, await self._courses.count_lessons(course.id))

    async def list_sections(self, course_id: UUID) -> list[SectionOutline]:
        # A published course may still have no visible sections, which is an
        # empty list; an unpublished one must look like a missing one.
        if await self._courses.get_course(course_id) is None:
            raise ContentNotAvailableError()
        return await self._outline([course_id])

    async def list_section_lessons(self, section_id: UUID) -> list[LessonSummary]:
        if await self._courses.get_section(section_id) is None:
            raise ContentNotAvailableError()
        return await self._courses.list_lessons([section_id])

    async def get_lesson(self, lesson_id: UUID, *, has_premium: bool) -> LessonInCourse:
        lesson = await self._courses.get_lesson(lesson_id)
        if lesson is None:
            raise ContentNotAvailableError()
        section = await self._courses.get_section(lesson.section_id)
        if section is None:
            # The lesson was withdrawn between the two reads.
            raise ContentNotAvailableError()
        course = await self._courses.get_course(section.course_id)
        if course is None:
            raise ContentNotAvailableError()
        if course.needs_premium and not has_premium:
            raise PremiumNeededError()
        return LessonInCourse(lesson, course.id)

    async def get_lesson_video(
        self, lesson_id: UUID, *, has_premium: bool
    ) -> LessonVideo:
        """The video of a lesson. All of them belong to Premium."""
        lesson = (await self.get_lesson(lesson_id, has_premium=has_premium)).lesson
        parts = video_of(lesson.content)
        if not parts:
            raise ContentNotAvailableError()
        if not has_premium:
            raise PremiumNeededError()
        return LessonVideo(lesson, parts)

    async def _outline(self, course_ids: Sequence[UUID]) -> list[SectionOutline]:
        """The visible sections of the courses with their visible lessons."""
        sections = await self._courses.list_sections(course_ids)
        lessons: defaultdict[UUID, list[LessonSummary]] = defaultdict(list)
        for lesson in await self._courses.list_lessons([item.id for item in sections]):
            lessons[lesson.section_id].append(lesson)
        return [SectionOutline(section, lessons[section.id]) for section in sections]
