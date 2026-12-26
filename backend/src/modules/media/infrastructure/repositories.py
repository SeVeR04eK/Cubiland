from collections.abc import Sequence
from datetime import datetime
from uuid import UUID

from sqlalchemy import ColumnElement, delete, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from src.modules.media.domain import MediaAsset, MediaKind
from src.modules.media.infrastructure.models import MediaAssetModel


class SqlAlchemyMediaAssetRepository:
    """Images in PostgreSQL.

    ``references`` are true for an image that something refers to. Only the
    composition root knows the tables that do.
    """

    def __init__(
        self, session: AsyncSession, references: Sequence[ColumnElement[bool]]
    ) -> None:
        self._session = session
        self._is_unused = ~or_(*references)

    async def add(self, asset: MediaAsset) -> None:
        self._session.add(
            MediaAssetModel(
                id=asset.id,
                kind=asset.kind.value,
                size=asset.size,
                created_at=asset.created_at,
            )
        )

    async def get(self, asset_id: UUID) -> MediaAsset | None:
        model = await self._session.get(MediaAssetModel, asset_id)
        return None if model is None else _to_domain(model)

    async def list_unused(self, created_before: datetime) -> Sequence[MediaAsset]:
        statement = (
            select(MediaAssetModel)
            .where(MediaAssetModel.created_at < created_before, self._is_unused)
            .order_by(MediaAssetModel.created_at)
        )
        return [_to_domain(model) for model in await self._session.scalars(statement)]

    async def delete_unused(self, asset_id: UUID) -> bool:
        deleted = await self._session.scalar(
            delete(MediaAssetModel)
            .where(MediaAssetModel.id == asset_id, self._is_unused)
            .returning(MediaAssetModel.id)
        )
        return deleted is not None


def _to_domain(model: MediaAssetModel) -> MediaAsset:
    return MediaAsset(
        id=model.id,
        kind=MediaKind(model.kind),
        size=model.size,
        created_at=model.created_at,
    )
