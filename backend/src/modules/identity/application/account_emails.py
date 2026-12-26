from datetime import datetime

PASSWORD_CHANGED_SUBJECT = "Your Cubiland password was changed"


def render_password_changed_email(frontend_url: str, changed_at: datetime) -> str:
    return (
        "Your Cubiland password was changed\n\n"
        f"The password of your Cubiland account was changed on "
        f"{_moment(changed_at)}. You were signed out on every device.\n\n"
        "If this was not you, set a new password now:\n\n"
        f"{frontend_url}/forgot-password"
    )


def _moment(at: datetime) -> str:
    return f"{at.day} {at:%B %Y} at {at:%H:%M} UTC"
