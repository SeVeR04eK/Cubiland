from collections.abc import AsyncIterator, Sequence
from contextlib import asynccontextmanager

from sqlalchemy import ColumnElement
from sqlalchemy.ext.asyncio import AsyncSession

from src.modules.media.application.unit_of_work import MediaUnitOfWork
from src.modules.media.domain import MediaAssetRepository
from src.modules.media.infrastructure.repositories import (
    SqlAlchemyMediaAssetRepository,
)


class SqlAlchemyMediaUnitOfWork:
    """The media repository with an AsyncSession and its transaction."""

    assets: MediaAssetRepository

    def __init__(
        self, session: AsyncSession, references: Sequence[ColumnElement[bool]]
    ) -> None:
        self.assets = SqlAlchemyMediaAssetRepository(session, references)
        self._session = session

    @asynccontextmanager
    async def transaction(self) -> AsyncIterator[MediaUnitOfWork]:
        async with self._session.begin():
            yield self
