from dataclasses import dataclass
from datetime import datetime
from enum import StrEnum
from uuid import UUID


class MediaKind(StrEnum):
    PROFILE_PICTURE = "PROFILE_PICTURE"
    LESSON_IMAGE = "LESSON_IMAGE"


@dataclass(frozen=True, slots=True, kw_only=True)
class MediaAsset:
    """An image in the object storage. It never changes: a new image is a new asset."""

    id: UUID
    kind: MediaKind
    size: int
    created_at: datetime

    @property
    def storage_key(self) -> str:
        return f"{self.kind.lower().replace('_', '-')}/{self.id}.webp"
