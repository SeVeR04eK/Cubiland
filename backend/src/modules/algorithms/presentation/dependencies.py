from typing import Annotated

from fastapi import Depends
from sqlalchemy.ext.asyncio import AsyncSession

from src.infrastructure.database.session import get_session
from src.modules.algorithms.application.attempt_service import AttemptService
from src.modules.algorithms.application.choice_service import ChoiceService
from src.modules.algorithms.application.mark_service import MarkService
from src.modules.algorithms.infrastructure.unit_of_work import (
    SqlAlchemyAlgorithmsUnitOfWork,
)


async def get_attempt_service(
    session: Annotated[AsyncSession, Depends(get_session)],
) -> AttemptService:
    return AttemptService(SqlAlchemyAlgorithmsUnitOfWork(session))


async def get_mark_service(
    session: Annotated[AsyncSession, Depends(get_session)],
) -> MarkService:
    return MarkService(SqlAlchemyAlgorithmsUnitOfWork(session))


async def get_choice_service(
    session: Annotated[AsyncSession, Depends(get_session)],
) -> ChoiceService:
    return ChoiceService(SqlAlchemyAlgorithmsUnitOfWork(session))
