class ReminderNotFoundError(Exception):
    """No reminder has this code: it was stopped, or never existed."""
