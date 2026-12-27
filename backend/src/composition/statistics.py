"""Cross-module wiring for the Statistics module.

Statistics calculates; Solving owns the solves. Statistics knows only Solving's
domain, so the repositories that read them are supplied here.
"""

from typing import Annotated

from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from src.composition.premium import premium_user_id
from src.composition.user_profiles import current_user_id
from src.infrastructure.database.session import get_session
from src.modules.solving.infrastructure.repositories import (
    SqlAlchemySolveRepository,
    SqlAlchemySolveResultRepository,
)
from src.modules.statistics.application.statistics_service import StatisticsService
from src.modules.statistics.presentation.router import build_router


async def get_statistics_service(
    session: Annotated[AsyncSession, Depends(get_session)],
) -> StatisticsService:
    return StatisticsService(
        SqlAlchemySolveResultRepository(session), SqlAlchemySolveRepository(session)
    )


def build_statistics_router() -> APIRouter:
    return build_router(current_user_id, premium_user_id, get_statistics_service)
