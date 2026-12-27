"""HTTP wiring for the News module, which may not import Identity."""

from typing import Annotated

from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from src.composition.user_profiles import admin_id
from src.infrastructure.database.session import get_session
from src.modules.news.application.news_editor import NewsEditor
from src.modules.news.application.news_service import NewsService
from src.modules.news.infrastructure.unit_of_work import SqlAlchemyNewsUnitOfWork
from src.modules.news.presentation.router import build_router
from src.shared.clock import SystemClock


async def get_news_service(
    session: Annotated[AsyncSession, Depends(get_session)],
) -> NewsService:
    return NewsService(SqlAlchemyNewsUnitOfWork(session))


async def get_news_editor(
    session: Annotated[AsyncSession, Depends(get_session)],
) -> NewsEditor:
    return NewsEditor(SqlAlchemyNewsUnitOfWork(session), SystemClock())


def build_news_router() -> APIRouter:
    return build_router(admin_id, get_news_service, get_news_editor)
