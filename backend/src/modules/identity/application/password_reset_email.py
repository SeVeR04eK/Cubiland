from datetime import timedelta


def render_password_reset_email(
    reset_url: str,
    token_lifetime: timedelta,
) -> str:
    lifetime_minutes = max(1, int(token_lifetime.total_seconds() // 60))
    lifetime_unit = "minute" if lifetime_minutes == 1 else "minutes"
    return (
        "Reset your Cubiland password\n\n"
        "We received a request to reset the password for your Cubiland account. "
        "Use the link below to choose a new password:\n\n"
        f"{reset_url}\n\n"
        f"This link expires in {lifetime_minutes} {lifetime_unit} and can be used "
        "once. If you did not request a password reset, you can ignore this email."
    )
