from datetime import timedelta
from urllib.parse import parse_qs, urlsplit

from src.modules.identity.application.email_verification_email import (
    build_email_verification_url,
    render_email_verification_email,
)


def test_verification_url_uses_frontend_origin_and_path() -> None:
    url = build_email_verification_url("https://app.example.test/", "abc_DEF-123")

    assert url == "https://app.example.test/verify-email?token=abc_DEF-123"


def test_verification_url_encodes_reserved_token_characters() -> None:
    raw_token = "a+b/c=d&e f?g#h"

    url = build_email_verification_url("https://app.example.test", raw_token)

    assert url.startswith("https://app.example.test/verify-email?token=")
    assert "&e" not in url
    assert "#" not in url
    assert " " not in url
    parsed = urlsplit(url)
    assert parse_qs(parsed.query) == {"token": [raw_token]}


def test_verification_email_contains_link_and_call_to_action() -> None:
    url = build_email_verification_url("https://app.example.test", "token")

    body = render_email_verification_email(url)

    assert "Verify my email" in body
    assert body.count(url) == 1
    assert "expires in 24 hours" in body
    assert "can be used once" in body


def test_verification_email_has_no_manual_post_instructions() -> None:
    body = render_email_verification_email(
        build_email_verification_url("https://app.example.test", "token")
    )

    assert "POST " not in body
    assert "JSON body" not in body
    assert "/api/v1/auth/verify-email" not in body
    assert "verification endpoint" not in body


def test_verification_email_lifetime_is_configurable() -> None:
    body = render_email_verification_email("https://x.test/v", timedelta(hours=1))

    assert "expires in 1 hour " in body
