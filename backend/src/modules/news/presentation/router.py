from collections.abc import Awaitable, Callable, Iterator
from contextlib import contextmanager
from typing import Annotated
from uuid import UUID

import structlog
from fastapi import APIRouter, Depends, HTTPException, Query, status

from src.modules.news.application.exceptions import (
    ArticleConflictError,
    ArticleNotFoundError,
)
from src.modules.news.application.news_editor import NewsEditor
from src.modules.news.application.news_service import NewsService
from src.modules.news.presentation.schemas import (
    AdminArticleListResponse,
    AdminArticleResponse,
    AdminArticleSummaryResponse,
    ArticleListResponse,
    ArticleRequest,
    ArticleResponse,
    ChangeArticleRequest,
    PaginationResponse,
)
from src.shared.domain import UserId

security_logger = structlog.get_logger("security")


def build_router(
    admin_id: Callable[..., Awaitable[UserId]],
    news_service: Callable[..., Awaitable[NewsService]],
    news_editor: Callable[..., Awaitable[NewsEditor]],
) -> APIRouter:
    router = APIRouter()
    router.include_router(_public_router(news_service))
    router.include_router(_admin_router(admin_id, news_editor))
    return router


def _public_router(news_service: Callable[..., Awaitable[NewsService]]) -> APIRouter:
    router = APIRouter(prefix="/news", tags=["news"])
    type News = Annotated[NewsService, Depends(news_service)]

    @router.get("")
    async def list_news(
        news: News,
        limit: Annotated[int, Query(ge=1, le=50)] = 10,
        offset: Annotated[int, Query(ge=0, le=100_000)] = 0,
    ) -> ArticleListResponse:
        """The published articles, the newest first."""
        articles, total = await news.list_articles(limit=limit, offset=offset)
        return ArticleListResponse(
            items=[ArticleResponse.from_article(article) for article in articles],
            pagination=PaginationResponse(limit=limit, offset=offset, total=total),
        )

    @router.get("/{slug}")
    async def get_news(slug: str, news: News) -> ArticleResponse:
        with _http_errors():
            return ArticleResponse.from_article(await news.get_article(slug))

    return router


def _admin_router(
    admin_id: Callable[..., Awaitable[UserId]],
    news_editor: Callable[..., Awaitable[NewsEditor]],
) -> APIRouter:
    router = APIRouter(prefix="/admin/news", tags=["admin"])
    type Admin = Annotated[UserId, Depends(admin_id)]
    type Editor = Annotated[NewsEditor, Depends(news_editor)]

    @router.get("", description="Every article, also drafts.")
    async def list_articles(_: Admin, editor: Editor) -> AdminArticleListResponse:
        return AdminArticleListResponse(
            items=[
                AdminArticleSummaryResponse.from_article(article)
                for article in await editor.list_articles()
            ]
        )

    @router.post("", status_code=status.HTTP_201_CREATED, description="Add a draft.")
    async def create_article(
        body: ArticleRequest, user_id: Admin, editor: Editor
    ) -> AdminArticleResponse:
        article = await editor.create_article(body.to_content())
        _log_change("create_article", article.id, user_id)
        return AdminArticleResponse.from_article(article)

    @router.get("/{article_id}")
    async def get_article(
        article_id: UUID, _: Admin, editor: Editor
    ) -> AdminArticleResponse:
        with _http_errors():
            return AdminArticleResponse.from_article(
                await editor.get_article(article_id)
            )

    @router.put(
        "/{article_id}",
        responses={409: {"description": "It has changed since `based_on`."}},
    )
    async def change_article(
        article_id: UUID, body: ChangeArticleRequest, user_id: Admin, editor: Editor
    ) -> AdminArticleResponse:
        with _http_errors():
            article = await editor.change_article(
                article_id, body.to_content(), based_on=body.based_on
            )
        _log_change("change_article", article_id, user_id)
        return AdminArticleResponse.from_article(article)

    @router.post("/{article_id}/publish")
    async def publish_article(
        article_id: UUID, user_id: Admin, editor: Editor
    ) -> AdminArticleResponse:
        with _http_errors():
            article = await editor.publish_article(article_id)
        _log_change("publish_article", article_id, user_id)
        return AdminArticleResponse.from_article(article)

    @router.post(
        "/{article_id}/unpublish",
        description="Make it a draft again. It keeps its address and its date.",
    )
    async def unpublish_article(
        article_id: UUID, user_id: Admin, editor: Editor
    ) -> AdminArticleResponse:
        with _http_errors():
            article = await editor.unpublish_article(article_id)
        _log_change("unpublish_article", article_id, user_id)
        return AdminArticleResponse.from_article(article)

    @router.delete(
        "/{article_id}",
        status_code=status.HTTP_204_NO_CONTENT,
        responses={409: {"description": "It is published."}},
    )
    async def delete_article(article_id: UUID, user_id: Admin, editor: Editor) -> None:
        with _http_errors():
            await editor.delete_article(article_id)
        _log_change("delete_article", article_id, user_id)

    return router


def _log_change(action: str, article_id: UUID, user_id: UserId) -> None:
    security_logger.info(
        "admin_content_changed",
        action=action,
        content_id=str(article_id),
        user_id=str(user_id.value),
    )


@contextmanager
def _http_errors() -> Iterator[None]:
    try:
        yield
    except ArticleNotFoundError:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND) from None
    except ArticleConflictError:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT) from None
