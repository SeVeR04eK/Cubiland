from datetime import datetime
from typing import Self

from pydantic import BaseModel, Field

from src.modules.shop.application.shop_service import (
    CoinChange,
    CoinHistory,
    ItemStatus,
    Shop,
)
from src.modules.shop.domain import CoinSource, Item, ItemKind, Look


class ShopItemResponse(BaseModel):
    item: Item
    kind: ItemKind
    price: int = Field(description="0 for the look that everyone begins with.")
    is_on_sale: bool
    is_owned: bool
    is_in_use: bool
    bought_at: datetime | None

    @classmethod
    def from_status(cls, status: ItemStatus) -> Self:
        return cls(
            item=status.item.item,
            kind=status.item.kind,
            price=status.item.price,
            is_on_sale=status.item.is_on_sale,
            is_owned=status.is_owned,
            is_in_use=status.is_in_use,
            bought_at=status.bought_at,
        )


class ShopResponse(BaseModel):
    coins: int
    items: list[ShopItemResponse]

    @classmethod
    def from_shop(cls, shop: Shop) -> Self:
        return cls(
            coins=shop.coins,
            items=[ShopItemResponse.from_status(status) for status in shop.items],
        )


class CoinChangeResponse(BaseModel):
    source: CoinSource
    reference: str = Field(
        description="The achievement, the id of the lesson, or the item."
    )
    amount: int = Field(description="Below zero for a purchase.")
    balance: int = Field(description="The coins of the user after this change.")
    happened_at: datetime

    @classmethod
    def from_change(cls, change: CoinChange) -> Self:
        return cls(
            source=change.entry.source,
            reference=change.entry.reference,
            amount=change.entry.amount,
            balance=change.balance,
            happened_at=change.entry.happened_at,
        )


class CoinHistoryResponse(BaseModel):
    coins: int
    items: list[CoinChangeResponse]

    @classmethod
    def from_history(cls, history: CoinHistory) -> Self:
        return cls(
            coins=history.coins,
            items=[CoinChangeResponse.from_change(item) for item in history.changes],
        )


class LookResponse(BaseModel):
    digits: Item
    mat: Item
    stickers: Item

    @classmethod
    def from_look(cls, look: Look) -> Self:
        return cls(digits=look.digits, mat=look.mat, stickers=look.stickers)
