from datetime import datetime
from typing import Protocol

from src.modules.media.domain import MediaKind


class Clock(Protocol):
    def now(self) -> datetime: ...


class ObjectStorage(Protocol):
    """Where the bytes are. Every method can raise ``StorageUnavailableError``."""

    async def put(self, key: str, data: bytes) -> None: ...

    async def get(self, key: str) -> bytes | None: ...

    async def delete(self, key: str) -> None:
        """Deleting what is not there is no error, so that it can be repeated."""
        ...


class ImageProcessor(Protocol):
    def process(self, data: bytes, kind: MediaKind) -> bytes:
        """Return the image as Cubiland stores it, or raise ``InvalidImageError``."""
        ...
