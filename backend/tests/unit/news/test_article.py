from datetime import UTC, datetime, timedelta
from uuid import uuid4

import pytest

from src.modules.news.domain import (
    MAX_SLUG_LENGTH,
    Article,
    ArticleContent,
    InvalidArticleError,
    Source,
    is_slug,
    slug_of,
)

NOW = datetime(2026, 12, 26, 12, tzinfo=UTC)
CONTENT = ArticleContent(title="A new record", text="First.\n\nSecond.", source=None)


@pytest.mark.parametrize(
    ("title", "slug"),
    [
        ("A new world record: 2.76!", "a-new-world-record-2-76"),
        ("Łódź Open – Résumé", "odz-open-resume"),
        ("Чемпионат", "news"),
        ("  3×3×3 with feet ", "3x3x3-with-feet"),
    ],
)
def test_the_title_becomes_an_address(title: str, slug: str) -> None:
    assert slug_of(title) == slug


@pytest.mark.parametrize("title", ["word " * 24, "x" * 120])
def test_a_long_title_ends_with_a_whole_word(title: str) -> None:
    slug = slug_of(title)

    assert len(slug) <= MAX_SLUG_LENGTH
    assert not slug.endswith("-")
    assert is_slug(slug)


def test_an_article_keeps_its_address_and_its_first_date() -> None:
    draft = Article.write(uuid4(), CONTENT, NOW)
    assert (draft.is_published, draft.slug, draft.published_at) == (False, None, None)

    published = draft.publish("a-new-record", NOW + timedelta(hours=1))
    withdrawn = published.unpublish(NOW + timedelta(hours=2))
    again = withdrawn.publish("another", NOW + timedelta(hours=3))

    assert withdrawn.is_published is False
    assert (again.slug, again.published_at) == (
        "a-new-record",
        NOW + timedelta(hours=1),
    )
    assert again.updated_at == NOW + timedelta(hours=3)


def test_what_changes_nothing_leaves_the_article_alone() -> None:
    article = Article.write(uuid4(), CONTENT, NOW)
    later = NOW + timedelta(hours=1)

    assert article.rewrite(CONTENT, later) is article
    assert article.unpublish(later) is article
    published = article.publish("a-new-record", NOW)
    assert published.publish("other", later) is published


@pytest.mark.parametrize(
    "url",
    [
        "javascript:alert(1)",
        "ftp://example.com/",
        "//example.com",
        "https://",
        "https:///path",
        "https://example.com/a b",
        "https://[broken",
        "https://example.com:port/",
        "https://example.com:65536/",
        "example.com",
        "",
        "https://example.com/" + "x" * 500,
    ],
)
def test_a_source_needs_a_web_address(url: str) -> None:
    with pytest.raises(InvalidArticleError):
        Source(name="Example", url=url)


@pytest.mark.parametrize(
    ("title", "text"),
    [("", "x"), (" ", "x"), ("x" * 121, "x"), ("x", "\n"), ("x", "\x00")],
)
def test_an_article_needs_a_title_and_a_text(title: str, text: str) -> None:
    with pytest.raises(InvalidArticleError):
        ArticleContent(title=title, text=text, source=None)


def test_a_published_article_needs_an_address() -> None:
    with pytest.raises(InvalidArticleError):
        Article(
            id=uuid4(),
            content=CONTENT,
            is_published=True,
            slug=None,
            published_at=NOW,
            created_at=NOW,
            updated_at=NOW,
        )
