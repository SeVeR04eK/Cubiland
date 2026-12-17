from datetime import timedelta
from urllib.parse import urlencode

EMAIL_VERIFICATION_SUBJECT = "Verify your Cubiland email address"
EMAIL_VERIFICATION_TOKEN_LIFETIME = timedelta(hours=24)


def build_email_verification_url(frontend_url: str, raw_token: str) -> str:
    query = urlencode({"token": raw_token})
    return f"{frontend_url.rstrip('/')}/verify-email?{query}"


def render_email_verification_email(
    verification_url: str,
    token_lifetime: timedelta = EMAIL_VERIFICATION_TOKEN_LIFETIME,
) -> str:
    lifetime_hours = max(1, int(token_lifetime.total_seconds() // 3600))
    lifetime_unit = "hour" if lifetime_hours == 1 else "hours"
    return (
        "Verify your Cubiland email address\n\n"
        "Thanks for joining Cubiland. Verify my email by opening the link "
        "below:\n\n"
        f"{verification_url}\n\n"
        f"This link expires in {lifetime_hours} {lifetime_unit} and can be used "
        "once. If you did not create a Cubiland account, you can ignore this "
        "email."
    )
