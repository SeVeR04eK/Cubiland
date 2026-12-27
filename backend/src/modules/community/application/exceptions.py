class PersonNotFoundError(Exception):
    """Raised for a profile that does not exist or that others must not see.

    Both look the same from outside, so that nobody learns who has an account.
    """


class ReportNotFoundError(Exception):
    """Raised when a report does not exist, or no longer."""


class MessageNotFoundError(Exception):
    """Raised for a message that the user does not see, or cannot delete."""


class CannotWriteError(Exception):
    """Raised when a user writes whom others do not see."""


class CompetitionNotFoundError(Exception):
    """Raised for a week without a competition, such as one to come."""


class CompetitionOverError(Exception):
    """Raised when a solve arrives for another week than the current one."""


class SolveOutOfOrderError(Exception):
    """Raised when another solve has to be done now than the one that was sent."""


class TooManyFriendsError(Exception):
    """Raised when one of both users cannot have another friend."""
