"""Cross-module wiring for the course content import.

Content Management decides what changes; Learning owns the tables. Content
Management knows only Learning's domain, so the repository that writes them is
supplied here.
"""

from sqlalchemy.ext.asyncio import AsyncSession

from src.modules.content_management.application.import_service import (
    Clock,
    CourseImportService,
)
from src.modules.content_management.infrastructure.unit_of_work import (
    SqlAlchemyCourseImportUnitOfWork,
)
from src.modules.learning.infrastructure.repositories import (
    SqlAlchemyCourseContentRepository,
)


def build_course_import_service(
    session: AsyncSession, clock: Clock
) -> CourseImportService:
    return CourseImportService(
        SqlAlchemyCourseImportUnitOfWork(
            session, SqlAlchemyCourseContentRepository(session)
        ),
        clock,
    )
