from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from sqlalchemy.ext.asyncio import AsyncSession

from src.modules.news.application.unit_of_work import NewsUnitOfWork
from src.modules.news.domain import ArticleRepository
from src.modules.news.infrastructure.repositories import SqlAlchemyArticleRepository


class SqlAlchemyNewsUnitOfWork:
    """The articles, with one AsyncSession and its transaction."""

    articles: ArticleRepository

    def __init__(self, session: AsyncSession) -> None:
        self.articles = SqlAlchemyArticleRepository(session)
        self._session = session

    @asynccontextmanager
    async def transaction(self) -> AsyncIterator[NewsUnitOfWork]:
        async with self._session.begin():
            yield self
