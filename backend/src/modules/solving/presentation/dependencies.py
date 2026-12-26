from typing import Annotated

from fastapi import Depends
from sqlalchemy.ext.asyncio import AsyncSession

from src.infrastructure.database.session import get_session
from src.modules.solving.application.import_service import SolveImportService
from src.modules.solving.application.session_service import SolveSessionService
from src.modules.solving.application.solve_service import SolveService
from src.modules.solving.infrastructure.unit_of_work import (
    SqlAlchemySolvingUnitOfWork,
)


async def get_solve_service(
    session: Annotated[AsyncSession, Depends(get_session)],
) -> SolveService:
    return SolveService(SqlAlchemySolvingUnitOfWork(session))


async def get_solve_import_service(
    session: Annotated[AsyncSession, Depends(get_session)],
) -> SolveImportService:
    return SolveImportService(SqlAlchemySolvingUnitOfWork(session))


async def get_solve_session_service(
    session: Annotated[AsyncSession, Depends(get_session)],
) -> SolveSessionService:
    return SolveSessionService(SqlAlchemySolvingUnitOfWork(session))
