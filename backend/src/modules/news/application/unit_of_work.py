from contextlib import AbstractAsyncContextManager
from typing import Protocol

from src.modules.news.domain import ArticleRepository


class NewsUnitOfWork(Protocol):
    articles: ArticleRepository

    def transaction(self) -> AbstractAsyncContextManager[NewsUnitOfWork]: ...
