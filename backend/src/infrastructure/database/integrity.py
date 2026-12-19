from sqlalchemy.exc import IntegrityError


def violated_constraint_name(error: IntegrityError) -> str | None:
    """Return the name of the constraint an asyncpg IntegrityError violated.

    SQLAlchemy wraps the asyncpg error in a DBAPI adapter: ``driver_exception``
    holds the asyncpg error on current SQLAlchemy versions, and older adapters
    only chain it as ``__cause__``. asyncpg exposes the name as
    ``constraint_name``; any other driver yields None.
    """
    driver_exception = getattr(error.orig, "driver_exception", None)
    if driver_exception is None and error.orig is not None:
        driver_exception = error.orig.__cause__
    return getattr(driver_exception, "constraint_name", None)
