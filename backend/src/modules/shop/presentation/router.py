from collections.abc import Awaitable, Callable
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, status

from src.modules.shop.application.exceptions import (
    ItemAlreadyOwnedError,
    ItemNotOnSaleError,
    ItemNotOwnedError,
    NotEnoughCoinsError,
)
from src.modules.shop.application.shop_service import ShopService
from src.modules.shop.domain import Item
from src.modules.shop.presentation.schemas import (
    CoinHistoryResponse,
    LookResponse,
    ShopResponse,
)
from src.shared.domain import UserId

type CurrentUserIdDependency = Callable[..., Awaitable[UserId]]
type ShopServiceDependency = Callable[..., Awaitable[ShopService]]


def build_router(
    current_user_id: CurrentUserIdDependency,
    shop_service: ShopServiceDependency,
) -> APIRouter:
    """Build the shop routes.

    As for Progression, the composition root passes in the authentication and the
    service, because only it may connect the shop to the other modules.
    """
    router = APIRouter(prefix="/shop", tags=["shop"])

    @router.get(
        "",
        description="Every item of the shop, and the coins of the user.",
    )
    async def get_shop(
        user_id: Annotated[UserId, Depends(current_user_id)],
        service: Annotated[ShopService, Depends(shop_service)],
    ) -> ShopResponse:
        return ShopResponse.from_shop(await service.get_shop(user_id))

    @router.get(
        "/coins",
        description="Every coin the user has earned and spent, the latest first.",
    )
    async def list_coins(
        user_id: Annotated[UserId, Depends(current_user_id)],
        service: Annotated[ShopService, Depends(shop_service)],
    ) -> CoinHistoryResponse:
        return CoinHistoryResponse.from_history(await service.list_coins(user_id))

    @router.get(
        "/look",
        description="The digits, the mat and the stickers that the user has in use.",
    )
    async def get_look(
        user_id: Annotated[UserId, Depends(current_user_id)],
        service: Annotated[ShopService, Depends(shop_service)],
    ) -> LookResponse:
        return LookResponse.from_look(await service.get_look(user_id))

    @router.post(
        "/items/{item}/buy",
        responses={
            409: {
                "description": (
                    "The user has the item, it is not on sale, or it costs more "
                    "coins than the user has. Nothing has changed."
                )
            }
        },
    )
    async def buy_item(
        item: Item,
        user_id: Annotated[UserId, Depends(current_user_id)],
        service: Annotated[ShopService, Depends(shop_service)],
    ) -> ShopResponse:
        try:
            shop = await service.buy(user_id, item)
        except (
            ItemAlreadyOwnedError,
            ItemNotOnSaleError,
            NotEnoughCoinsError,
        ):
            raise HTTPException(status_code=status.HTTP_409_CONFLICT) from None
        return ShopResponse.from_shop(shop)

    @router.post(
        "/items/{item}/use",
        responses={409: {"description": "The user does not have the item."}},
    )
    async def use_item(
        item: Item,
        user_id: Annotated[UserId, Depends(current_user_id)],
        service: Annotated[ShopService, Depends(shop_service)],
    ) -> LookResponse:
        try:
            look = await service.use(user_id, item)
        except ItemNotOwnedError:
            raise HTTPException(status_code=status.HTTP_409_CONFLICT) from None
        return LookResponse.from_look(look)

    return router
