"""Framework-independent News domain model."""

from src.modules.news.domain.entities import (
    MAX_SLUG_LENGTH,
    MAX_SOURCE_NAME_LENGTH,
    MAX_SOURCE_URL_LENGTH,
    MAX_TEXT_LENGTH,
    MAX_TITLE_LENGTH,
    Article,
    ArticleContent,
    Source,
    is_slug,
    slug_of,
)
from src.modules.news.domain.exceptions import InvalidArticleError
from src.modules.news.domain.repositories import ArticleRepository

__all__ = [
    "MAX_SLUG_LENGTH",
    "MAX_SOURCE_NAME_LENGTH",
    "MAX_SOURCE_URL_LENGTH",
    "MAX_TEXT_LENGTH",
    "MAX_TITLE_LENGTH",
    "Article",
    "ArticleContent",
    "ArticleRepository",
    "InvalidArticleError",
    "Source",
    "is_slug",
    "slug_of",
]
