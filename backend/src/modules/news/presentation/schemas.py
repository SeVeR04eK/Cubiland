from datetime import datetime
from typing import Annotated, Self
from uuid import UUID

from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    StringConstraints,
    model_validator,
)

from src.modules.news.domain import (
    MAX_SOURCE_NAME_LENGTH,
    MAX_SOURCE_URL_LENGTH,
    MAX_TEXT_LENGTH,
    MAX_TITLE_LENGTH,
    Article,
    ArticleContent,
    Source,
)

# PostgreSQL cannot store NUL characters.
_NO_NUL = r"^[^\x00]*$"
_TEXT = "Plain text. An empty line begins a new paragraph."


class _Request(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


class SourceRequest(_Request):
    name: Annotated[
        str,
        StringConstraints(
            min_length=1, max_length=MAX_SOURCE_NAME_LENGTH, pattern=_NO_NUL
        ),
    ]
    url: Annotated[
        str,
        StringConstraints(
            max_length=MAX_SOURCE_URL_LENGTH, pattern=r"^https?://[^\s/]\S*$"
        ),
    ] = Field(examples=["https://www.worldcubeassociation.org/"])

    @model_validator(mode="after")
    def _is_valid(self) -> Self:
        # The pattern is only for the documentation; the domain knows better.
        self.to_source()
        return self

    def to_source(self) -> Source:
        return Source(name=self.name, url=self.url)


class ArticleRequest(_Request):
    title: Annotated[
        str,
        StringConstraints(min_length=1, max_length=MAX_TITLE_LENGTH, pattern=_NO_NUL),
    ]
    text: Annotated[
        str,
        StringConstraints(min_length=1, max_length=MAX_TEXT_LENGTH, pattern=_NO_NUL),
    ] = Field(description=_TEXT)
    source: SourceRequest | None = Field(
        description="Where it is from. Null for news of Cubiland itself."
    )

    def to_content(self) -> ArticleContent:
        return ArticleContent(
            title=self.title,
            text=self.text,
            source=self.source.to_source() if self.source else None,
        )


class ChangeArticleRequest(ArticleRequest):
    based_on: datetime = Field(
        description="The `updated_at` of the article that the author has changed."
    )


class SourceResponse(BaseModel):
    name: str
    url: str

    @classmethod
    def from_source(cls, source: Source | None) -> Self | None:
        return cls(name=source.name, url=source.url) if source else None


class ArticleResponse(BaseModel):
    slug: str = Field(description="Names the article in addresses.")
    title: str
    text: str = Field(description=_TEXT)
    source: SourceResponse | None
    published_at: datetime

    @classmethod
    def from_article(cls, article: Article) -> Self:
        if article.slug is None or article.published_at is None:
            raise ValueError("The article was never published.")
        return cls(
            slug=article.slug,
            published_at=article.published_at,
            title=article.content.title,
            text=article.content.text,
            source=SourceResponse.from_source(article.content.source),
        )


class PaginationResponse(BaseModel):
    limit: int
    offset: int
    total: int


class ArticleListResponse(BaseModel):
    items: list[ArticleResponse]
    pagination: PaginationResponse


class AdminArticleSummaryResponse(BaseModel):
    id: UUID
    title: str
    is_published: bool
    slug: str | None = Field(description="Null until it is published the first time.")
    published_at: datetime | None
    updated_at: datetime

    @classmethod
    def from_article(cls, article: Article) -> Self:
        return cls(
            id=article.id,
            title=article.content.title,
            is_published=article.is_published,
            slug=article.slug,
            published_at=article.published_at,
            updated_at=article.updated_at,
        )


class AdminArticleListResponse(BaseModel):
    items: list[AdminArticleSummaryResponse] = Field(
        description="Drafts first, then the newest."
    )


class AdminArticleResponse(AdminArticleSummaryResponse):
    text: str = Field(description=_TEXT)
    source: SourceResponse | None

    @classmethod
    def from_article(cls, article: Article) -> Self:
        summary = AdminArticleSummaryResponse.from_article(article)
        return cls(
            **summary.model_dump(),
            text=article.content.text,
            source=SourceResponse.from_source(article.content.source),
        )
