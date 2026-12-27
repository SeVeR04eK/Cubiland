class AlreadyPremiumError(Exception):
    """Raised when someone with a running subscription wants to begin another."""


class NoCustomerError(Exception):
    """Raised when the payment service does not know the user."""


class PaymentsUnavailableError(Exception):
    """Raised when the payment service is not configured or does not answer."""


class InvalidPaymentMessageError(Exception):
    """Raised for a message that does not come from the payment service."""
