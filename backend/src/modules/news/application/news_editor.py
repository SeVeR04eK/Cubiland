from datetime import datetime
from uuid import UUID, uuid4

from src.modules.news.application.exceptions import (
    ArticleConflictError,
    ArticleNotFoundError,
)
from src.modules.news.application.unit_of_work import NewsUnitOfWork
from src.modules.news.domain import (
    MAX_SLUG_LENGTH,
    Article,
    ArticleContent,
    slug_of,
)
from src.shared.clock import Clock


class NewsEditor:
    """What administrators do with the articles."""

    def __init__(self, unit_of_work: NewsUnitOfWork, clock: Clock) -> None:
        self._unit_of_work = unit_of_work
        self._clock = clock

    async def list_articles(self) -> list[Article]:
        async with self._unit_of_work.transaction() as work:
            return await work.articles.list_all()

    async def get_article(self, article_id: UUID) -> Article:
        async with self._unit_of_work.transaction() as work:
            article = await work.articles.get(article_id)
        if article is None:
            raise ArticleNotFoundError()
        return article

    async def create_article(self, content: ArticleContent) -> Article:
        article = Article.write(uuid4(), content, self._clock.now())
        async with self._unit_of_work.transaction() as work:
            await work.articles.add(article)
        return article

    async def change_article(
        self, article_id: UUID, content: ArticleContent, *, based_on: datetime
    ) -> Article:
        """Replace the text of an article that was last changed at ``based_on``.

        If it has changed since then, the author has not seen the newer text and
        would overwrite it.
        """
        async with self._unit_of_work.transaction() as work:
            article = await _load_for_change(work, article_id)
            if article.updated_at != based_on:
                raise ArticleConflictError()
            changed = article.rewrite(content, self._clock.now())
            await work.articles.update(changed)
        return changed

    async def publish_article(self, article_id: UUID) -> Article:
        async with self._unit_of_work.transaction() as work:
            article = await _load_for_change(work, article_id)
            changed = article.publish(
                await _free_slug(work, article), self._clock.now()
            )
            await work.articles.update(changed)
        return changed

    async def unpublish_article(self, article_id: UUID) -> Article:
        """Make it a draft again. It keeps its address and its date."""
        async with self._unit_of_work.transaction() as work:
            article = await _load_for_change(work, article_id)
            changed = article.unpublish(self._clock.now())
            await work.articles.update(changed)
        return changed

    async def delete_article(self, article_id: UUID) -> None:
        """Only a draft, so that nothing disappears that people are reading."""
        async with self._unit_of_work.transaction() as work:
            article = await _load_for_change(work, article_id)
            if article.is_published:
                raise ArticleConflictError()
            await work.articles.delete(article_id)


async def _load_for_change(work: NewsUnitOfWork, article_id: UUID) -> Article:
    article = await work.articles.get_for_update(article_id)
    if article is None:
        raise ArticleNotFoundError()
    return article


async def _free_slug(work: NewsUnitOfWork, article: Article) -> str:
    slug = slug_of(article.content.title)
    if not await work.articles.is_slug_taken(slug):
        return slug
    # No other article has this end.
    end = f"-{article.id.hex[:8]}"
    return slug[: MAX_SLUG_LENGTH - len(end)].rstrip("-") + end
