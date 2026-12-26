from datetime import datetime

from src.modules.learning.domain import Course, Lesson, PublicationStatus


def published_at(
    status: PublicationStatus, before: Course | Lesson | None, now: datetime
) -> datetime | None:
    """When content with this new status was last published, if it ever was."""
    was_published = before is not None and before.status is PublicationStatus.PUBLISHED
    if status is PublicationStatus.PUBLISHED and not was_published:
        return now
    return before.published_at if before is not None else None
