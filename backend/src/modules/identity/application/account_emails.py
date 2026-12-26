from datetime import datetime
from urllib.parse import urlencode

CONFIRM_EMAIL_SUBJECT = "Confirm your new Cubiland email address"
EMAIL_CHANGED_SUBJECT = "Your Cubiland email address was changed"
PASSWORD_CHANGED_SUBJECT = "Your Cubiland password was changed"


def render_password_changed_email(frontend_url: str, changed_at: datetime) -> str:
    return (
        "Your Cubiland password was changed\n\n"
        f"The password of your Cubiland account was changed on "
        f"{_moment(changed_at)}. You were signed out on every device.\n\n"
        "If this was not you, set a new password now:\n\n"
        f"{frontend_url}/forgot-password"
    )


def render_confirm_email(frontend_url: str, raw_token: str, lifetime_hours: int) -> str:
    link = f"{frontend_url}/confirm-email?{urlencode({'token': raw_token})}"
    return (
        "Confirm your new Cubiland email address\n\n"
        "Open the link below to use this address for your Cubiland account:\n\n"
        f"{link}\n\n"
        f"This link expires in {lifetime_hours} hours and can be used once. Until "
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


def _moment(at: datetime) -> str:
    return f"{at.day} {at:%B %Y} at {at:%H:%M} UTC"
