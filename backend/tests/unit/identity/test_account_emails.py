import re
from datetime import UTC, datetime, timedelta
from urllib.parse import parse_qs, urlsplit

import pytest

from src.modules.identity.application.account_emails import account_emails_in
from src.shared.language import Language

FRONTEND = "https://app.example.test"


TOKEN = "a+b/c=d&e f?g#h"
NOW = datetime(2026, 12, 27, 18, 30, tzinfo=UTC)
ENGLISH = account_emails_in(Language.ENGLISH, FRONTEND)


@pytest.mark.parametrize("language", Language)
def test_link_opens_the_page_with_the_token(language: Language) -> None:
    texts = account_emails_in(language, f"{FRONTEND}/")

    for email, path in [
        (texts.verify_email(TOKEN), "/verify-email"),
        (texts.confirm_email(TOKEN), "/confirm-email"),
        (texts.reset_password(TOKEN, timedelta(1)), "/reset-password"),
    ]:
        [link] = re.findall(rf"{FRONTEND}\S*", email.body)
        parsed = urlsplit(link)
        assert (parsed.path, parsed.fragment) == (path, "")
        assert parse_qs(parsed.query) == {"token": [TOKEN]}


@pytest.mark.parametrize("language", Language)
def test_warning_says_what_changed_and_where_to_undo_it(language: Language) -> None:
    texts = account_emails_in(language, FRONTEND)
    address = "someone@example.test"

    for email in [
        texts.google_connected(address, NOW),
        texts.google_disconnected(address, NOW),
        texts.email_changed(address, NOW),
    ]:
        assert address in email.body
        assert "18:30" in email.body
        assert FRONTEND in email.body


def test_verification_email_has_no_manual_post_instructions() -> None:
    body = ENGLISH.verify_email("token").body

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
    assert text in ENGLISH.verify_email("token", lifetime).body


@pytest.mark.parametrize(
    ("lifetime", "text"),
    [
        (timedelta(minutes=15), "expires in 15 minutes "),
        (timedelta(minutes=1), "expires in 1 minute "),
        (timedelta(seconds=5), "expires in 1 minute "),
    ],
)
def test_reset_email_names_the_lifetime(lifetime: timedelta, text: str) -> None:
    assert text in ENGLISH.reset_password("token", lifetime).body
