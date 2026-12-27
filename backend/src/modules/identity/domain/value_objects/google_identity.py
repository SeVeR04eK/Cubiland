from dataclasses import dataclass

from src.modules.identity.domain.value_objects.email import Email


@dataclass(frozen=True, slots=True)
class GoogleIdentity:
    """Someone who has just shown that a Google account is theirs."""

    # Google's number for the account. Unlike the address it never changes.
    subject: str
    # Google has confirmed that the address belongs to them.
    email: Email
