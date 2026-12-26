from collections.abc import Sequence
from dataclasses import dataclass
from datetime import UTC, datetime

from src.modules.shop.application.deeds import Deeds
from src.modules.shop.application.exceptions import (
    ItemAlreadyOwnedError,
    ItemNotOnSaleError,
    ItemNotOwnedError,
    NotEnoughCoinsError,
)
from src.modules.shop.application.unit_of_work import ShopUnitOfWork
from src.modules.shop.domain import (
    ITEMS,
    CoinEntry,
    CoinSource,
    Deed,
    Item,
    Look,
    ShopItem,
    balance_of,
    coins_for,
    in_order,
)
from src.shared.domain import UserId


@dataclass(frozen=True, slots=True)
class ItemStatus:
    item: ShopItem
    is_owned: bool
    is_in_use: bool
    # None for an item that is free or not the user's.
    bought_at: datetime | None


@dataclass(frozen=True, slots=True)
class Shop:
    coins: int
    items: list[ItemStatus]


@dataclass(frozen=True, slots=True)
class CoinChange:
    entry: CoinEntry
    # The coins of the user after it.
    balance: int


@dataclass(frozen=True, slots=True)
class CoinHistory:
    coins: int
    # The latest first.
    changes: list[CoinChange]


class ShopService:
    """Use cases for the authenticated user's own coins and look.

    Callers pass the ``UserId`` they authenticated. Coins follow from what users
    have done in other modules, so those modules need not know about them.
    Whenever coins are read or spent, new deeds are rewarded first. What a user
    did before there were coins therefore counts too.
    """

    def __init__(self, deeds: Deeds, unit_of_work: ShopUnitOfWork) -> None:
        self._deeds = deeds
        self._unit_of_work = unit_of_work

    async def get_shop(self, user_id: UserId) -> Shop:
        deeds = await self._deeds.list_for_user(user_id)
        async with self._unit_of_work.transaction() as work:
            entries = await _reward(work, user_id, deeds)
            look = await work.looks.get(user_id)
        return _shop(entries, look or _first_look(user_id))

    async def list_coins(self, user_id: UserId) -> CoinHistory:
        deeds = await self._deeds.list_for_user(user_id)
        async with self._unit_of_work.transaction() as work:
            entries = await _reward(work, user_id, deeds)
        balance = 0
        changes: list[CoinChange] = []
        for entry in in_order(entries):
            balance += entry.amount
            changes.append(CoinChange(entry, balance))
        return CoinHistory(coins=balance, changes=changes[::-1])

    async def buy(self, user_id: UserId, item: Item) -> Shop:
        deeds = await self._deeds.list_for_user(user_id)
        async with self._unit_of_work.transaction() as work:
            # Another purchase of the user waits here until this one is stored.
            look = await work.looks.get_or_add_for_update(_first_look(user_id))
            entries = await _reward(work, user_id, deeds)
            offer = ITEMS[item]
            if _owns(entries, offer):
                raise ItemAlreadyOwnedError()
            if not offer.is_on_sale:
                raise ItemNotOnSaleError()
            if balance_of(entries) < offer.price:
                raise NotEnoughCoinsError()
            now = datetime.now(UTC)
            purchase = CoinEntry(
                user_id=user_id,
                source=CoinSource.PURCHASE,
                reference=item.value,
                amount=-offer.price,
                happened_at=now,
                created_at=now,
            )
            await work.coins.add([purchase])
        return _shop([*entries, purchase], look)

    async def get_look(self, user_id: UserId) -> Look:
        return await self._unit_of_work.looks.get(user_id) or _first_look(user_id)

    async def use(self, user_id: UserId, item: Item) -> Look:
        async with self._unit_of_work.transaction() as work:
            look = await work.looks.get_or_add_for_update(_first_look(user_id))
            entries = await work.coins.list_for_user(user_id)
            if not _owns(entries, ITEMS[item]):
                raise ItemNotOwnedError()
            if not look.uses(item):
                look = look.using(item, datetime.now(UTC))
                await work.looks.update(look)
        return look


async def _reward(
    work: ShopUnitOfWork, user_id: UserId, deeds: Sequence[Deed]
) -> list[CoinEntry]:
    """Store the coins of new deeds, and return every entry of the user."""
    entries = await work.coins.list_for_user(user_id)
    rewarded = {(entry.source, entry.reference) for entry in entries}
    now = datetime.now(UTC)
    rewards = [
        CoinEntry(
            user_id=user_id,
            source=deed.source,
            reference=deed.reference,
            amount=amount,
            happened_at=deed.done_at,
            created_at=now,
        )
        for deed in deeds
        if (deed.source, deed.reference) not in rewarded
        and (amount := coins_for(deed)) > 0
    ]
    if rewards:
        await work.coins.add(rewards)
    return [*entries, *rewards]


def _first_look(user_id: UserId) -> Look:
    now = datetime.now(UTC)
    return Look(user_id=user_id, created_at=now, updated_at=now)


def _purchase_of(entries: Sequence[CoinEntry], item: Item) -> CoinEntry | None:
    return next(
        (
            entry
            for entry in entries
            if entry.source is CoinSource.PURCHASE and entry.reference == item.value
        ),
        None,
    )


def _owns(entries: Sequence[CoinEntry], item: ShopItem) -> bool:
    return item.is_free or _purchase_of(entries, item.item) is not None


def _shop(entries: Sequence[CoinEntry], look: Look) -> Shop:
    items: list[ItemStatus] = []
    for item in ITEMS.values():
        purchase = _purchase_of(entries, item.item)
        items.append(
            ItemStatus(
                item=item,
                is_owned=_owns(entries, item),
                is_in_use=look.uses(item.item),
                bought_at=purchase.happened_at if purchase else None,
            )
        )
    return Shop(coins=balance_of(entries), items=items)
