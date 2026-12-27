"""An article about what happens in speedcubing."""

import re
import unicodedata
from dataclasses import dataclass, replace
from datetime import datetime
from typing import Self
from urllib.parse import urlsplit
from uuid import UUID

from src.modules.news.domain.exceptions import InvalidArticleError

MAX_TITLE_LENGTH = 120
MAX_TEXT_LENGTH = 10_000
MAX_SOURCE_NAME_LENGTH = 100
MAX_SOURCE_URL_LENGTH = 500
MAX_SLUG_LENGTH = 80
_SLUG = re.compile(rf"[a-z0-9-]{{1,{MAX_SLUG_LENGTH}}}")


@dataclass(frozen=True, slots=True, kw_only=True)
class Source:
    """Where the author knows it from, so that readers can check it."""

    name: str
    url: str

    def __post_init__(self) -> None:
        _check("name of the source", self.name, MAX_SOURCE_NAME_LENGTH)
        _check("address of the source", self.url, MAX_SOURCE_URL_LENGTH)
        # Readers follow the link, so it must not run a script.
        if not _is_web_address(self.url):
            raise InvalidArticleError("The address of the source is not valid.")


@dataclass(frozen=True, slots=True, kw_only=True)
class ArticleContent:
    """What the author writes. An empty line begins a new paragraph."""

    title: str
    text: str
    source: Source | None

    def __post_init__(self) -> None:
        _check("title", self.title, MAX_TITLE_LENGTH)
        _check("text", self.text, MAX_TEXT_LENGTH)


@dataclass(frozen=True, slots=True, kw_only=True)
class Article:
    id: UUID
    content: ArticleContent
    is_published: bool
    # Both are set when it is published for the first time, and stay: others may
    # have linked to it.
    slug: str | None
    published_at: datetime | None
    created_at: datetime
    updated_at: datetime

    def __post_init__(self) -> None:
        if self.is_published and (self.slug is None or self.published_at is None):
            raise InvalidArticleError("A published article needs an address.")

    @classmethod
    def write(cls, article_id: UUID, content: ArticleContent, at: datetime) -> Self:
        return cls(
            id=article_id,
            content=content,
            is_published=False,
            slug=None,
            published_at=None,
            created_at=at,
            updated_at=at,
        )

    def rewrite(self, content: ArticleContent, at: datetime) -> Self:
        if content == self.content:
            return self
        return replace(self, content=content, updated_at=at)

    def publish(self, slug: str, at: datetime) -> Self:
        """``slug`` is used only the first time."""
        if self.is_published:
            return self
        return replace(
            self,
            is_published=True,
            slug=self.slug or slug,
            published_at=self.published_at or at,
            updated_at=at,
        )

    def unpublish(self, at: datetime) -> Self:
        if not self.is_published:
            return self
        return replace(self, is_published=False, updated_at=at)


def is_slug(value: str) -> bool:
    """Whether an article can have this address at all."""
    return _SLUG.fullmatch(value) is not None


def slug_of(title: str) -> str:
    """The title as a part of an address, such as "a-new-world-record"."""
    # The sign in "3×3×3" would be lost.
    letters = unicodedata.normalize("NFKD", title.replace("×", "x"))
    plain = letters.encode("ascii", "ignore").decode()
    words = re.findall(r"[a-z0-9]+", plain.lower())
    slug = ""
    for word in words:
        longer = f"{slug}-{word}" if slug else word[:MAX_SLUG_LENGTH]
        if len(longer) > MAX_SLUG_LENGTH:
            break
        slug = longer
    # A title in another script leaves nothing.
    return slug or "news"


def _check(name: str, value: str, max_length: int) -> None:
    if not value.strip() or len(value) > max_length:
        raise InvalidArticleError(f"The {name} is missing or too long.")
    if "\x00" in value:
        raise InvalidArticleError(f"The {name} is not valid.")


def _is_web_address(url: str) -> bool:
    try:
        parts = urlsplit(url)
        # Only looking at the port tells whether it is one.
        _ = parts.port
    except ValueError:
        return False
    return (
        parts.scheme in ("http", "https")
        and bool(parts.hostname)
        and not any(character.isspace() for character in url)
    )
