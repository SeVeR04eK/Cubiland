from uuid import UUID

from sqlalchemy import delete, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from src.modules.news.domain import Article, ArticleContent, Source
from src.modules.news.infrastructure.models import ArticleModel


class SqlAlchemyArticleRepository:
    def __init__(self, session: AsyncSession) -> None:
        self._session = session

    async def list_published(self, *, limit: int, offset: int) -> list[Article]:
        models = await self._session.scalars(
            select(ArticleModel)
            .where(ArticleModel.is_published)
            .order_by(ArticleModel.published_at.desc(), ArticleModel.id.desc())
            .limit(limit)
            .offset(offset)
        )
        return [_article_from_model(model) for model in models]

    async def count_published(self) -> int:
        count = await self._session.scalar(
            select(func.count())
            .select_from(ArticleModel)
            .where(ArticleModel.is_published)
        )
        return count or 0

    async def get_published(self, slug: str) -> Article | None:
        model = await self._session.scalar(
            select(ArticleModel).where(
                ArticleModel.slug == slug, ArticleModel.is_published
            )
        )
        return None if model is None else _article_from_model(model)

    async def list_all(self) -> list[Article]:
        models = await self._session.scalars(
            select(ArticleModel).order_by(
                ArticleModel.is_published,
                ArticleModel.published_at.desc().nulls_first(),
                ArticleModel.created_at.desc(),
                ArticleModel.id,
            )
        )
        return [_article_from_model(model) for model in models]

    async def get(self, article_id: UUID) -> Article | None:
        model = await self._session.get(ArticleModel, article_id)
        return None if model is None else _article_from_model(model)

    async def get_for_update(self, article_id: UUID) -> Article | None:
        model = await self._session.get(ArticleModel, article_id, with_for_update=True)
        return None if model is None else _article_from_model(model)

    async def is_slug_taken(self, slug: str) -> bool:
        found = await self._session.scalar(
            select(ArticleModel.id).where(ArticleModel.slug == slug)
        )
        return found is not None

    async def add(self, article: Article) -> None:
        self._session.add(ArticleModel(id=article.id, **_values(article)))
        await self._session.flush()

    async def update(self, article: Article) -> None:
        model = await self._session.get_one(ArticleModel, article.id)
        for name, value in _values(article).items():
            setattr(model, name, value)
        await self._session.flush()

    async def delete(self, article_id: UUID) -> None:
        await self._session.execute(
            delete(ArticleModel).where(ArticleModel.id == article_id)
        )


def _values(article: Article) -> dict[str, object]:
    content = article.content
    return {
        "title": content.title,
        "text": content.text,
        "source_name": content.source and content.source.name,
        "source_url": content.source and content.source.url,
        "is_published": article.is_published,
        "slug": article.slug,
        "published_at": article.published_at,
        "created_at": article.created_at,
        "updated_at": article.updated_at,
    }


def _article_from_model(model: ArticleModel) -> Article:
    source = None
    if model.source_name is not None and model.source_url is not None:
        source = Source(name=model.source_name, url=model.source_url)
    return Article(
        id=model.id,
        content=ArticleContent(title=model.title, text=model.text, source=source),
        is_published=model.is_published,
        slug=model.slug,
        published_at=model.published_at,
        created_at=model.created_at,
        updated_at=model.updated_at,
    )
