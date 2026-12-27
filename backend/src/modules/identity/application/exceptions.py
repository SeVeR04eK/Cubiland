class EmailDeliveryError(Exception):
    """Raised when a verification email cannot be delivered."""

    retryable = True

    def __init__(
        self, message: str = "", *, error_code: str = "delivery_failed"
    ) -> None:
        super().__init__(message)
        self.error_code = error_code


class PermanentEmailDeliveryError(EmailDeliveryError):
    """Raised when the provider rejects a delivery permanently."""

    retryable = False


class EmailOutboxPayloadDecryptionError(EmailDeliveryError):
    """Raised when an outbox message cannot be safely decrypted."""

    retryable = False


class PasswordResetOutboxPersistenceError(Exception):
    """Raised when a password reset email cannot be persisted to the outbox."""


class InvalidAccountProfileError(Exception):
    """Raised when the profiles module rejects a username or display name."""


class UsernameUnavailableError(Exception):
    """Raised when a registration's username already belongs to a profile."""

    def __init__(self, message: str = "Username is already in use.") -> None:
        super().__init__(message)


class GoogleSignInError(Exception):
    """Raised when Google does not confirm who someone is."""


class SubscriptionNotEndedError(Exception):
    """Raised when the user would go on paying for an account that is deleted."""
