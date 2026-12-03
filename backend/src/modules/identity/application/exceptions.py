class EmailDeliveryError(Exception):
    """Raised when a verification email cannot be delivered."""


class EmailOutboxPayloadDecryptionError(EmailDeliveryError):
    """Raised when an outbox message cannot be safely decrypted."""
