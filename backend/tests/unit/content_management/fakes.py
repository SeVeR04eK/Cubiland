from collections.abc import AsyncIterator, Sequence
from contextlib import asynccontextmanager
from uuid import UUID

from src.modules.learning.domain import Course, CourseSection, Lesson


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

    async def delete(
        self,
        *,
        courses: Sequence[UUID] = (),
        sections: Sequence[UUID] = (),
        lessons: Sequence[UUID] = (),
    ) -> None:
        for items, ids in (
            (self.courses, courses),
            (self.sections, sections),
            (self.lessons, lessons),
        ):
            for id_ in ids:
                del items[id_]


class InMemoryUnitOfWork:
    def __init__(self) -> None:
        self.content = InMemoryContent()

    @asynccontextmanager
    async def transaction(self) -> AsyncIterator[InMemoryUnitOfWork]:
        yield self
