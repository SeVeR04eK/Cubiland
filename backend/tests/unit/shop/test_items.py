from datetime import UTC, datetime, timedelta

import pytest

from src.modules.shop.domain import ITEMS, Item, ItemKind, Look
from src.shared.domain import UserId

NOW = datetime(2026, 12, 26, 12, tzinfo=UTC)


def test_every_item_is_in_the_shop() -> None:
    assert set(ITEMS) == set(Item)


@pytest.mark.parametrize("kind", ItemKind)
def test_everyone_begins_with_the_one_free_item_of_a_kind(kind: ItemKind) -> None:
    look = Look(user_id=UserId.new(), created_at=NOW, updated_at=NOW)

    free = [item for item in ITEMS.values() if item.kind is kind and item.is_free]

    assert len(free) == 1
    assert look.uses(free[0].item)


@pytest.mark.parametrize("item", Item)
def test_an_item_takes_the_place_of_the_other_of_its_kind(item: Item) -> None:
    look = Look(user_id=UserId.new(), created_at=NOW, updated_at=NOW)
    later = NOW + timedelta(minutes=1)

    changed = look.using(item, later)

    assert changed.uses(item)
    assert changed.updated_at == later
    kinds = [
        ITEMS[used].kind for used in (changed.digits, changed.mat, changed.stickers)
    ]
    assert kinds == [ItemKind.DIGITS, ItemKind.MAT, ItemKind.STICKERS]
