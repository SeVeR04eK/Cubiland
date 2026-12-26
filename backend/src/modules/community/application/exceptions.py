class PersonNotFoundError(Exception):
    """Raised for a profile that does not exist or that others must not see.

    Both look the same from outside, so that nobody learns who has an account.
    """


class ReportNotFoundError(Exception):
    """Raised when a report does not exist, or no longer."""
