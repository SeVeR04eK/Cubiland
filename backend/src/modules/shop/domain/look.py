from dataclasses import dataclass, replace
from datetime import datetime

from src.modules.shop.domain.items import ITEMS, Item, ItemKind
from src.shared.domain import UserId


@dataclass(frozen=True, slots=True, kw_only=True)
class Look:
    """The item of each kind that a user has in use."""

    user_id: UserId
    digits: Item = Item.DIGITS_ROUND
    mat: Item = Item.MAT_SLATE
    stickers: Item = Item.STICKERS_CLASSIC
    created_at: datetime
    updated_at: datetime

    def uses(self, item: Item) -> bool:
        return item in (self.digits, self.mat, self.stickers)

    def using(self, item: Item, now: datetime) -> Look:
        """The same look with this item in place of the other of its kind."""
        match ITEMS[item].kind:
            case ItemKind.DIGITS:
                return replace(self, digits=item, updated_at=now)
            case ItemKind.MAT:
                return replace(self, mat=item, updated_at=now)
            case ItemKind.STICKERS:
                return replace(self, stickers=item, updated_at=now)
