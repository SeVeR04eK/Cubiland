from dataclasses import dataclass
from enum import StrEnum


class ItemKind(StrEnum):
    """What an item changes. A user has one item of each kind in use."""

    # The figures of the timer and of every large time.
    DIGITS = "DIGITS"
    # The dark ground of the pages.
    MAT = "MAT"
    # The colours of every cube.
    STICKERS = "STICKERS"


class Item(StrEnum):
    """Stored with the user, so a value never changes its meaning."""

    DIGITS_ROUND = "DIGITS_ROUND"
    DIGITS_STICKERS = "DIGITS_STICKERS"
    DIGITS_SEGMENTS = "DIGITS_SEGMENTS"
    DIGITS_HEAVY = "DIGITS_HEAVY"
    MAT_SLATE = "MAT_SLATE"
    MAT_MOSS = "MAT_MOSS"
    MAT_NIGHT = "MAT_NIGHT"
    MAT_BRICK = "MAT_BRICK"
    MAT_PLUM = "MAT_PLUM"
    STICKERS_CLASSIC = "STICKERS_CLASSIC"
    STICKERS_PASTEL = "STICKERS_PASTEL"
    STICKERS_EARTH = "STICKERS_EARTH"
    STICKERS_BRIGHT = "STICKERS_BRIGHT"


@dataclass(frozen=True, slots=True)
class ShopItem:
    item: Item
    kind: ItemKind
    # Nothing for the look that everyone begins with.
    price: int = 0
    is_on_sale: bool = True

    @property
    def is_free(self) -> bool:
        return self.price == 0


# In the order of the shop. An item that is taken off sale stays in the list,
# because the users who have it keep it.
ITEMS = {
    item.item: item
    for item in (
        ShopItem(Item.DIGITS_ROUND, ItemKind.DIGITS),
        ShopItem(Item.DIGITS_STICKERS, ItemKind.DIGITS, 60),
        ShopItem(Item.DIGITS_SEGMENTS, ItemKind.DIGITS, 80),
        ShopItem(Item.DIGITS_HEAVY, ItemKind.DIGITS, 40),
        ShopItem(Item.MAT_SLATE, ItemKind.MAT),
        ShopItem(Item.MAT_MOSS, ItemKind.MAT, 40),
        ShopItem(Item.MAT_NIGHT, ItemKind.MAT, 40),
        ShopItem(Item.MAT_BRICK, ItemKind.MAT, 40),
        ShopItem(Item.MAT_PLUM, ItemKind.MAT, 40, is_on_sale=False),
        ShopItem(Item.STICKERS_CLASSIC, ItemKind.STICKERS),
        ShopItem(Item.STICKERS_PASTEL, ItemKind.STICKERS, 100),
        ShopItem(Item.STICKERS_EARTH, ItemKind.STICKERS, 100),
        ShopItem(Item.STICKERS_BRIGHT, ItemKind.STICKERS, 150),
    )
}
