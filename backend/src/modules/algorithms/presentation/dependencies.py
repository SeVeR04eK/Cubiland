from typing import Annotated

from fastapi import Depends
from sqlalchemy.ext.asyncio import AsyncSession

from src.infrastructure.database.session import get_session
from src.modules.algorithms.application.attempt_service import AttemptService
from src.modules.algorithms.infrastructure.unit_of_work import (
    SqlAlchemyAlgorithmsUnitOfWork,
)


async def get_attempt_service(
    session: Annotated[AsyncSession, Depends(get_session)],
) -> AttemptService:
    return AttemptService(SqlAlchemyAlgorithmsUnitOfWork(session))
