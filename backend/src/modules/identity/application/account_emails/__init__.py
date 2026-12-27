"""The emails about an account, in every language."""

from typing import assert_never

from src.modules.identity.application.account_emails.base import (
    EMAIL_CHANGE_LIFETIME,
    EMAIL_VERIFICATION_LIFETIME,
    AccountEmails,
)
from src.modules.identity.application.account_emails.english import (
    EnglishAccountEmails,
)
from src.shared.language import Language

__all__ = [
    "EMAIL_CHANGE_LIFETIME",
    "EMAIL_VERIFICATION_LIFETIME",
    "AccountEmails",
    "account_emails_in",
]


def account_emails_in(language: Language, frontend_url: str) -> AccountEmails:
    match language:
        case Language.ENGLISH:
            return EnglishAccountEmails(frontend_url)
        case _:
            assert_never(language)
