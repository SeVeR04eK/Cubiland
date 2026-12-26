import asyncio
from datetime import timedelta
from uuid import UUID, uuid4

from src.modules.media.application.contracts import ImageProcessor, ObjectStorage
from src.modules.media.application.exceptions import (
    MediaNotFoundError,
    StorageUnavailableError,
)
from src.modules.media.application.unit_of_work import MediaUnitOfWork
from src.modules.media.domain import MediaAsset, MediaKind
from src.shared.clock import Clock

# So long can an image wait for the profile or the lesson that will show it.
UNUSED_FOR = timedelta(days=1)


class MediaService:
    """Images that people upload.

    ``storage`` is None on a server without object storage: nothing can be
    uploaded there, and nothing has been.
    """

    def __init__(
        self,
        unit_of_work: MediaUnitOfWork,
        storage: ObjectStorage | None,
        images: ImageProcessor,
        clock: Clock,
    ) -> None:
        self._unit_of_work = unit_of_work
        self._storage = storage
        self._images = images
        self._clock = clock

    @property
    def is_available(self) -> bool:
        return self._storage is not None

    async def store(self, kind: MediaKind, data: bytes) -> MediaAsset:
        """Store the image. Whoever refers to the asset keeps it from deletion."""
        if self._storage is None:
            raise StorageUnavailableError()
        # Decoding takes a while and would hold up all other requests.
        image = await asyncio.to_thread(self._images.process, data, kind)
        asset = MediaAsset(
            id=uuid4(), kind=kind, size=len(image), created_at=self._clock.now()
        )
        # The row first: a file without one would stay in the storage for good,
        # and a row without a file is cleaned up like any unused image.
        async with self._unit_of_work.transaction() as work:
            await work.assets.add(asset)
        await self._storage.put(asset.storage_key, image)
        return asset

    async def read(self, asset_id: UUID) -> bytes:
        async with self._unit_of_work.transaction() as work:
            asset = await work.assets.get(asset_id)
        if asset is None:
            raise MediaNotFoundError()
        if self._storage is None:
            raise StorageUnavailableError()
        image = await self._storage.get(asset.storage_key)
        if image is None:
            raise MediaNotFoundError()
        return image

    async def delete_unused(self) -> int:
        """Delete the images that nothing refers to any more, for good."""
        if self._storage is None:
            return 0
        async with self._unit_of_work.transaction() as work:
            unused = await work.assets.list_unused(self._clock.now() - UNUSED_FOR)
        deleted = 0
        for asset in unused:
            async with self._unit_of_work.transaction() as work:
                # The file goes before this is committed, so that an interrupted
                # run is made up for by the next.
                if await work.assets.delete_unused(asset.id):
                    await self._storage.delete(asset.storage_key)
                    deleted += 1
        return deleted
