import re
from datetime import timedelta
from urllib.parse import parse_qs, urlsplit

import pytest

from src.modules.identity.application.account_emails import (
    render_confirm_email,
    render_reset_password_email,
    render_verify_email,
)

FRONTEND = "https://app.example.test"


@pytest.mark.parametrize(
    ("body", "path"),
    [
        (render_verify_email(FRONTEND, "a+b/c=d&e f?g#h"), "/verify-email"),
        (render_confirm_email(FRONTEND, "a+b/c=d&e f?g#h"), "/confirm-email"),
        (
            render_reset_password_email(FRONTEND, "a+b/c=d&e f?g#h", timedelta(1)),
            "/reset-password",
        ),
    ],
)
def test_link_opens_the_page_with_the_token(body: str, path: str) -> None:
    [link] = re.findall(rf"{FRONTEND}\S*", body)

    parsed = urlsplit(link)
    assert (parsed.path, parsed.fragment) == (path, "")
    assert parse_qs(parsed.query) == {"token": ["a+b/c=d&e f?g#h"]}
    assert "can be used once" in body


def test_verification_email_has_no_manual_post_instructions() -> None:
    body = render_verify_email(FRONTEND, "token")

    assert "Verify my email" in body
    assert "POST " not in body
    assert "JSON body" not in body
    assert "/api/v1/auth/verify-email" not in body
    assert "verification endpoint" not in body


@pytest.mark.parametrize(
    ("lifetime", "text"),
    [
        (timedelta(hours=24), "expires in 24 hours "),
        (timedelta(hours=1), "expires in 1 hour "),
        (timedelta(minutes=5), "expires in 1 hour "),
    ],
)
def test_verification_email_names_the_lifetime(lifetime: timedelta, text: str) -> None:
    assert text in render_verify_email(FRONTEND, "token", lifetime)


@pytest.mark.parametrize(
    ("lifetime", "text"),
    [
        (timedelta(minutes=15), "expires in 15 minutes "),
        (timedelta(minutes=1), "expires in 1 minute "),
        (timedelta(seconds=5), "expires in 1 minute "),
    ],
)
def test_reset_email_names_the_lifetime(lifetime: timedelta, text: str) -> None:
    assert text in render_reset_password_email(FRONTEND, "token", lifetime)
