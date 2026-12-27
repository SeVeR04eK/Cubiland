from datetime import datetime, timedelta

from src.modules.identity.application.account_emails.base import (
    EMAIL_CHANGE_LIFETIME,
    EMAIL_VERIFICATION_LIFETIME,
    AccountEmails,
)
from src.modules.identity.application.email_outbox import EmailText


class EnglishAccountEmails(AccountEmails):
    def verify_email(
        self,
        raw_token: str,
        lifetime: timedelta = EMAIL_VERIFICATION_LIFETIME,
    ) -> EmailText:
        return _email(
            "Verify your Cubiland email address",
            "Thanks for joining Cubiland. Verify my email by opening the link "
            "below:\n\n"
            f"{self._link('verify-email', raw_token)}\n\n"
            f"This link expires in {_hours(lifetime)} and can be used "
            "once. If you did not create a Cubiland account, you can ignore this "
            "email.",
        )

    def reset_password(self, raw_token: str, lifetime: timedelta) -> EmailText:
        return _email(
            "Reset your Cubiland password",
            "We received a request to reset the password for your Cubiland account. "
            "Use the link below to choose a new password:\n\n"
            f"{self._link('reset-password', raw_token)}\n\n"
            f"This link expires in {_minutes(lifetime)} and can be used "
            "once. If you did not request a password reset, you can ignore this email.",
        )

    def password_changed(self, changed_at: datetime) -> EmailText:
        return _email(
            "Your Cubiland password was changed",
            f"The password of your Cubiland account was changed on "
            f"{_moment(changed_at)}. You were signed out on every device.\n\n"
            "If this was not you, set a new password now:\n\n"
            f"{self._frontend_url}/forgot-password",
        )

    def google_connected(self, google_email: str, connected_at: datetime) -> EmailText:
        return _email(
            "Google now opens your Cubiland account",
            f"The Google account {google_email} was connected on {_moment(connected_at)}. "
            "It opens your Cubiland account without the password.\n\n"
            "If this was not you, someone else knows your password. Disconnect Google "
            "and set a new password:\n\n"
            f"{self._frontend_url}/account",
        )

    def google_disconnected(
        self, google_email: str, disconnected_at: datetime
    ) -> EmailText:
        return _email(
            "Google no longer opens your Cubiland account",
            f"The Google account {google_email} was disconnected on "
            f"{_moment(disconnected_at)}. Your password still works.\n\n"
            "If this was not you, someone else knows your password. Set a new one:\n\n"
            f"{self._frontend_url}/forgot-password",
        )

    def confirm_email(
        self, raw_token: str, lifetime: timedelta = EMAIL_CHANGE_LIFETIME
    ) -> EmailText:
        return _email(
            "Confirm your new Cubiland email address",
            "Open the link below to use this address for your Cubiland account:\n\n"
            f"{self._link('confirm-email', raw_token)}\n\n"
            f"This link expires in {_hours(lifetime)} and can be used once. Until "
            "then your old address stays. If you did not ask for this, you can ignore "
            "this email.",
        )

    def email_changed(self, new_email: str, changed_at: datetime) -> EmailText:
        return _email(
            "Your Cubiland email address was changed",
            f"Your Cubiland account uses {new_email} since {_moment(changed_at)}. This "
            "address no longer belongs to it.\n\n"
            "If this was not you, someone else knows your password. Sign in with your "
            "username, then change the address back and set a new password:\n\n"
            f"{self._frontend_url}/account",
        )


def _email(title: str, text: str) -> EmailText:
    return EmailText(subject=title, body=f"{title}\n\n{text}")


def _hours(lifetime: timedelta) -> str:
    return _count(lifetime // timedelta(hours=1), "hour")


def _minutes(lifetime: timedelta) -> str:
    return _count(lifetime // timedelta(minutes=1), "minute")


def _count(number: int, unit: str) -> str:
    # A link that lasts less than one unit still lasts "1 hour" at most.
    number = max(1, number)
    return f"{number} {unit if number == 1 else f'{unit}s'}"


def _moment(at: datetime) -> str:
    return f"{at.day} {at:%B %Y} at {at:%H:%M} UTC"
