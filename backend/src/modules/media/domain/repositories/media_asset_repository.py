from collections.abc import Sequence
from datetime import datetime
from typing import Protocol
from uuid import UUID

from src.modules.media.domain.entities import MediaAsset


class MediaAssetRepository(Protocol):
    async def add(self, asset: MediaAsset) -> None: ...

    async def get(self, asset_id: UUID) -> MediaAsset | None: ...

    async def list_unused(self, created_before: datetime) -> Sequence[MediaAsset]:
        """Older assets that nothing refers to, such as a replaced picture."""
        ...

    async def delete_unused(self, asset_id: UUID) -> bool:
        """Return False, and keep the asset, if something refers to it by now."""
        ...
