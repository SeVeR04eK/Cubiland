"""The emails about an account."""

from datetime import datetime, timedelta
from urllib.parse import urlencode

VERIFY_EMAIL_SUBJECT = "Verify your Cubiland email address"
RESET_PASSWORD_SUBJECT = "Reset your Cubiland password"
CONFIRM_EMAIL_SUBJECT = "Confirm your new Cubiland email address"
EMAIL_CHANGED_SUBJECT = "Your Cubiland email address was changed"
PASSWORD_CHANGED_SUBJECT = "Your Cubiland password was changed"
GOOGLE_CONNECTED_SUBJECT = "Google now opens your Cubiland account"
GOOGLE_DISCONNECTED_SUBJECT = "Google no longer opens your Cubiland account"

EMAIL_VERIFICATION_LIFETIME = timedelta(hours=24)
EMAIL_CHANGE_LIFETIME = timedelta(hours=24)


def render_verify_email(
    frontend_url: str,
    raw_token: str,
    lifetime: timedelta = EMAIL_VERIFICATION_LIFETIME,
) -> str:
    return (
        "Verify your Cubiland email address\n\n"
        "Thanks for joining Cubiland. Verify my email by opening the link "
        "below:\n\n"
        f"{_link(frontend_url, 'verify-email', raw_token)}\n\n"
        f"This link expires in {_hours(lifetime)} and can be used "
        "once. If you did not create a Cubiland account, you can ignore this "
        "email."
    )


def render_reset_password_email(
    frontend_url: str, raw_token: str, lifetime: timedelta
) -> str:
    return (
        "Reset your Cubiland password\n\n"
        "We received a request to reset the password for your Cubiland account. "
        "Use the link below to choose a new password:\n\n"
        f"{_link(frontend_url, 'reset-password', raw_token)}\n\n"
        f"This link expires in {_minutes(lifetime)} and can be used "
        "once. If you did not request a password reset, you can ignore this email."
    )


def render_password_changed_email(frontend_url: str, changed_at: datetime) -> str:
    return (
        "Your Cubiland password was changed\n\n"
        f"The password of your Cubiland account was changed on "
        f"{_moment(changed_at)}. You were signed out on every device.\n\n"
        "If this was not you, set a new password now:\n\n"
        f"{frontend_url}/forgot-password"
    )


def render_google_connected_email(
    frontend_url: str, google_email: str, connected_at: datetime
) -> str:
    return (
        "Google now opens your Cubiland account\n\n"
        f"The Google account {google_email} was connected on {_moment(connected_at)}. "
        "It opens your Cubiland account without the password.\n\n"
        "If this was not you, someone else knows your password. Disconnect Google "
        "and set a new password:\n\n"
        f"{frontend_url}/account"
    )


def render_google_disconnected_email(
    frontend_url: str, google_email: str, disconnected_at: datetime
) -> str:
    return (
        "Google no longer opens your Cubiland account\n\n"
        f"The Google account {google_email} was disconnected on "
        f"{_moment(disconnected_at)}. Your password still works.\n\n"
        "If this was not you, someone else knows your password. Set a new one:\n\n"
        f"{frontend_url}/forgot-password"
    )


def render_confirm_email(
    frontend_url: str, raw_token: str, lifetime: timedelta = EMAIL_CHANGE_LIFETIME
) -> str:
    return (
        "Confirm your new Cubiland email address\n\n"
        "Open the link below to use this address for your Cubiland account:\n\n"
        f"{_link(frontend_url, 'confirm-email', raw_token)}\n\n"
        f"This link expires in {_hours(lifetime)} and can be used once. Until "
        "then your old address stays. If you did not ask for this, you can ignore "
        "this email."
    )


def render_email_changed_email(
    frontend_url: str, new_email: str, changed_at: datetime
) -> str:
    return (
        "Your Cubiland email address was changed\n\n"
        f"Your Cubiland account uses {new_email} since {_moment(changed_at)}. This "
        "address no longer belongs to it.\n\n"
        "If this was not you, someone else knows your password. Sign in with your "
        "username, then change the address back and set a new password:\n\n"
        f"{frontend_url}/account"
    )


def _link(frontend_url: str, page: str, raw_token: str) -> str:
    return f"{frontend_url}/{page}?{urlencode({'token': raw_token})}"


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
