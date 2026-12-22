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
    # The service combines several queries into one answer. A single snapshot
    # keeps an import that commits between them from mixing old and new content.
    # This must be the session's first use: the isolation level cannot change
    # once a transaction has started.
    await session.connection(execution_options={"isolation_level": "REPEATABLE READ"})
    return CourseService(SqlAlchemyPublishedCourseRepository(session))
