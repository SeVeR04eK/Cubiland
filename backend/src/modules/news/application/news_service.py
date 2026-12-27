from src.modules.news.application.exceptions import ArticleNotFoundError
from src.modules.news.application.unit_of_work import NewsUnitOfWork
from src.modules.news.domain import Article, is_slug


class NewsService:
    """The published articles, for everyone."""

    def __init__(self, unit_of_work: NewsUnitOfWork) -> None:
        self._unit_of_work = unit_of_work

    async def list_articles(
        self, *, limit: int, offset: int
    ) -> tuple[list[Article], int]:
        """A part of them, the newest first, and how many there are."""
        async with self._unit_of_work.transaction() as work:
            return (
                await work.articles.list_published(limit=limit, offset=offset),
                await work.articles.count_published(),
            )

    async def get_article(self, slug: str) -> Article:
        # Anything else could be a text that PostgreSQL does not take.
        if not is_slug(slug):
            raise ArticleNotFoundError()
        async with self._unit_of_work.transaction() as work:
            article = await work.articles.get_published(slug)
        if article is None:
            raise ArticleNotFoundError()
        return article
