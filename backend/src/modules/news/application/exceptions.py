class ArticleNotFoundError(Exception):
    """Raised for an article that does not exist, or that readers must not see."""


class ArticleConflictError(Exception):
    """Raised when an article is no longer as the author has last seen it."""
