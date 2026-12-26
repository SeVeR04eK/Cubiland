from collections.abc import AsyncIterator, Sequence
from contextlib import asynccontextmanager
from datetime import UTC, datetime
from uuid import UUID

from src.modules.media.application.exceptions import (
    InvalidImageError,
    StorageUnavailableError,
)
from src.modules.media.application.media_service import MediaService
from src.modules.media.domain import MediaAsset, MediaKind

NOW = datetime(2026, 12, 26, 12, tzinfo=UTC)


class InMemoryAssets:
    def __init__(self) -> None:
        self.by_id: dict[UUID, MediaAsset] = {}
        self.used: set[UUID] = set()

    async def add(self, asset: MediaAsset) -> None:
        self.by_id[asset.id] = asset

    async def get(self, asset_id: UUID) -> MediaAsset | None:
        return self.by_id.get(asset_id)

    async def list_unused(self, created_before: datetime) -> Sequence[MediaAsset]:
        return [
            asset
            for asset in self.by_id.values()
            if asset.created_at < created_before and asset.id not in self.used
        ]

    async def delete_unused(self, asset_id: UUID) -> bool:
        if asset_id in self.used:
            return False
        del self.by_id[asset_id]
        return True


class InMemoryUnitOfWork:
    def __init__(self) -> None:
        self.assets = InMemoryAssets()

    @asynccontextmanager
    async def transaction(self) -> AsyncIterator[InMemoryUnitOfWork]:
        before = dict(self.assets.by_id)
        try:
            yield self
        except BaseException:
            self.assets.by_id = before
            raise


class InMemoryStorage:
    def __init__(self) -> None:
        self.files: dict[str, bytes] = {}
        self.is_down = False

    def _check(self) -> None:
        if self.is_down:
            raise StorageUnavailableError()

    async def put(self, key: str, data: bytes) -> None:
        self._check()
        self.files[key] = data

    async def get(self, key: str) -> bytes | None:
        self._check()
        return self.files.get(key)

    async def delete(self, key: str) -> None:
        self._check()
        self.files.pop(key, None)


class FakeImages:
    """Takes everything for an image that begins with "image"."""

    def process(self, data: bytes, kind: MediaKind) -> bytes:
        if not data.startswith(b"image"):
            raise InvalidImageError()
        return data + b" as " + kind.encode()


class FixedClock:
    def __init__(self, now: datetime = NOW) -> None:
        self.current = now

    def now(self) -> datetime:
        return self.current


class Media:
    """The service with everything around it, to look at afterwards."""

    def __init__(self, *, has_storage: bool = True) -> None:
        self.unit_of_work = InMemoryUnitOfWork()
        self.assets = self.unit_of_work.assets
        self.storage = InMemoryStorage()
        self.clock = FixedClock()
        self.service = MediaService(
            self.unit_of_work,
            self.storage if has_storage else None,
            FakeImages(),
            self.clock,
        )
