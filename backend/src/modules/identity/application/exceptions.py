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
