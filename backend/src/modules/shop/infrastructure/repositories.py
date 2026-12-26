from collections.abc import Sequence
from typing import Any

from sqlalchemy import select, update
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from src.modules.shop.domain import CoinEntry, CoinSource, Item, Look
from src.modules.shop.infrastructure.models import CoinEntryModel, LookModel
from src.shared.domain import UserId


class SqlAlchemyCoinEntryRepository:
    """Stores the changes of coins. Callers own the transaction."""

    def __init__(self, session: AsyncSession) -> None:
        self._session = session

    async def list_for_user(self, user_id: UserId) -> list[CoinEntry]:
        models = await self._session.scalars(
            select(CoinEntryModel).where(CoinEntryModel.user_id == user_id.value)
        )
        return [
            CoinEntry(
                user_id=UserId(model.user_id),
                source=CoinSource(model.source),
                reference=model.reference,
                amount=model.amount,
                happened_at=model.happened_at,
                created_at=model.created_at,
            )
            for model in models
        ]

    async def add(self, entries: Sequence[CoinEntry]) -> None:
        # Two requests can reward the same deed at the same time.
        await self._session.execute(
            insert(CoinEntryModel)
            .values(
                [
                    {
                        "user_id": entry.user_id.value,
                        "source": entry.source.value,
                        "reference": entry.reference,
                        "amount": entry.amount,
                        "happened_at": entry.happened_at,
                        "created_at": entry.created_at,
                    }
                    for entry in entries
                ]
            )
            .on_conflict_do_nothing()
        )


class SqlAlchemyLookRepository:
    """Stores what users have in use. Callers own the transaction."""

    def __init__(self, session: AsyncSession) -> None:
        self._session = session

    async def get(self, user_id: UserId) -> Look | None:
        model = await self._session.get(LookModel, user_id.value)
        return None if model is None else _look_from_model(model)

    async def get_or_add_for_update(self, look: Look) -> Look:
        # Inserted before it is read, because a row that does not exist yet
        # cannot be locked.
        await self._session.execute(
            insert(LookModel)
            .values(
                user_id=look.user_id.value,
                created_at=look.created_at,
                **_items_of(look),
            )
            .on_conflict_do_nothing()
        )
        models = await self._session.scalars(
            select(LookModel)
            .where(LookModel.user_id == look.user_id.value)
            .with_for_update()
            .execution_options(populate_existing=True)
        )
        return _look_from_model(models.one())

    async def update(self, look: Look) -> None:
        await self._session.execute(
            update(LookModel)
            .where(LookModel.user_id == look.user_id.value)
            .values(**_items_of(look))
        )


def _items_of(look: Look) -> dict[str, Any]:
    return {
        "digits": look.digits.value,
        "mat": look.mat.value,
        "stickers": look.stickers.value,
        "updated_at": look.updated_at,
    }


def _look_from_model(model: LookModel) -> Look:
    return Look(
        user_id=UserId(model.user_id),
        digits=Item(model.digits),
        mat=Item(model.mat),
        stickers=Item(model.stickers),
        created_at=model.created_at,
        updated_at=model.updated_at,
    )
