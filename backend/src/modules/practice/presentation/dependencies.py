from typing import Annotated

from fastapi import Depends
from sqlalchemy.ext.asyncio import AsyncSession

from src.infrastructure.database.session import get_session
from src.modules.practice.application.drill_result_service import DrillResultService
from src.modules.practice.infrastructure.unit_of_work import (
    SqlAlchemyPracticeUnitOfWork,
)


async def get_drill_result_service(
    session: Annotated[AsyncSession, Depends(get_session)],
) -> DrillResultService:
    return DrillResultService(SqlAlchemyPracticeUnitOfWork(session))
