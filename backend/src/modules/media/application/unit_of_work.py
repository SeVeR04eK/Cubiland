from contextlib import AbstractAsyncContextManager
from typing import Protocol

from src.modules.media.domain import MediaAssetRepository


class MediaUnitOfWork(Protocol):
    """The media repository with one database transaction around it."""

    assets: MediaAssetRepository

    def transaction(self) -> AbstractAsyncContextManager[MediaUnitOfWork]: ...
