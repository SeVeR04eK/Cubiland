"""Cross-module wiring for the course content import and the admin panel.

Content Management decides what changes; Learning owns the tables. Content
Management knows only Learning's domain, so the repository that writes them is
supplied here.
"""

from typing import Annotated

from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from src.composition.user_profiles import admin_id
from src.infrastructure.database.session import get_session
from src.modules.content_management.application.course_editor import CourseEditor
from src.modules.content_management.application.import_service import (
    Clock,
    CourseImportService,
)
from src.modules.content_management.infrastructure.unit_of_work import (
    SqlAlchemyCourseContentUnitOfWork,
)
from src.modules.content_management.presentation.router import build_router
from src.modules.learning.infrastructure.repositories import (
    SqlAlchemyCourseContentRepository,
)
from src.shared.clock import SystemClock


def _unit_of_work(session: AsyncSession) -> SqlAlchemyCourseContentUnitOfWork:
    return SqlAlchemyCourseContentUnitOfWork(
        session, SqlAlchemyCourseContentRepository(session)
    )


def build_course_import_service(
    session: AsyncSession, clock: Clock
) -> CourseImportService:
    return CourseImportService(_unit_of_work(session), clock)


async def get_course_editor(
    session: Annotated[AsyncSession, Depends(get_session)],
) -> CourseEditor:
    return CourseEditor(_unit_of_work(session), SystemClock())


def build_admin_courses_router() -> APIRouter:
    return build_router(admin_id, get_course_editor)
