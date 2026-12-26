class ItemAlreadyOwnedError(Exception):
    """Raised when a user buys an item that they already have."""


class ItemNotOnSaleError(Exception):
    """Raised when a user buys an item that the shop does not sell."""


class NotEnoughCoinsError(Exception):
    """Raised when an item costs more coins than the user has."""


class ItemNotOwnedError(Exception):
    """Raised when a user puts an item to use that they do not have."""
