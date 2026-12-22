from typing import Annotated

from fastapi import Depends
from sqlalchemy.ext.asyncio import AsyncSession

from src.infrastructure.database.session import get_session
from src.modules.learning.application.course_service import CourseService
from src.modules.learning.infrastructure.repositories import (
    SqlAlchemyPublishedCourseRepository,
)


async def get_course_service(
    session: Annotated[AsyncSession, Depends(get_session)],
) -> CourseService:
    return CourseService(SqlAlchemyPublishedCourseRepository(session))
