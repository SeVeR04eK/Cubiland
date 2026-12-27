from abc import ABC, abstractmethod
from datetime import datetime, timedelta
from urllib.parse import urlencode

from src.modules.identity.application.email_outbox import EmailText

EMAIL_VERIFICATION_LIFETIME = timedelta(hours=24)
EMAIL_CHANGE_LIFETIME = timedelta(hours=24)


class AccountEmails(ABC):
    """The emails about an account in one language."""

    def __init__(self, frontend_url: str) -> None:
        self._frontend_url = frontend_url.rstrip("/")

    @abstractmethod
    def verify_email(
        self, raw_token: str, lifetime: timedelta = EMAIL_VERIFICATION_LIFETIME
    ) -> EmailText: ...

    @abstractmethod
    def reset_password(self, raw_token: str, lifetime: timedelta) -> EmailText: ...

    @abstractmethod
    def password_changed(self, changed_at: datetime) -> EmailText: ...

    @abstractmethod
    def google_connected(
        self, google_email: str, connected_at: datetime
    ) -> EmailText: ...

    @abstractmethod
    def google_disconnected(
        self, google_email: str, disconnected_at: datetime
    ) -> EmailText: ...

    @abstractmethod
    def confirm_email(
        self, raw_token: str, lifetime: timedelta = EMAIL_CHANGE_LIFETIME
    ) -> EmailText: ...

    @abstractmethod
    def email_changed(self, new_email: str, changed_at: datetime) -> EmailText: ...

    def _link(self, page: str, raw_token: str) -> str:
        return f"{self._frontend_url}/{page}?{urlencode({'token': raw_token})}"
