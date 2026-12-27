from typing import Any

from sqlalchemy import delete, select, update
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from src.modules.premium.domain import Plan, PremiumAccount, Subscription
from src.modules.premium.infrastructure.models import PremiumAccountModel
from src.shared.domain import UserId


class SqlAlchemyPremiumAccountRepository:
    """Stores who pays for Premium. Callers own the transaction."""

    def __init__(self, session: AsyncSession) -> None:
        self._session = session

    async def get(self, user_id: UserId) -> PremiumAccount | None:
        model = await self._session.scalar(
            select(PremiumAccountModel)
            .where(PremiumAccountModel.user_id == user_id.value)
            .execution_options(populate_existing=True)
        )
        return _account_from_model(model) if model else None

    async def get_by_customer_for_update(
        self, customer_id: str
    ) -> PremiumAccount | None:
        model = await self._session.scalar(
            select(PremiumAccountModel)
            .where(PremiumAccountModel.customer_id == customer_id)
            .with_for_update()
            .execution_options(populate_existing=True)
        )
        return _account_from_model(model) if model else None

    async def get_or_add(self, account: PremiumAccount) -> PremiumAccount:
        await self._session.execute(
            insert(PremiumAccountModel)
            .values(
                user_id=account.user_id.value,
                customer_id=account.customer_id,
                **_subscription_values(account.subscription),
            )
            .on_conflict_do_nothing(index_elements=[PremiumAccountModel.user_id])
        )
        stored = await self.get(account.user_id)
        assert stored is not None
        return stored

    async def update(self, account: PremiumAccount) -> None:
        await self._session.execute(
            update(PremiumAccountModel)
            .where(PremiumAccountModel.user_id == account.user_id.value)
            .values(**_subscription_values(account.subscription))
        )

    async def delete_customer(self, customer_id: str) -> None:
        await self._session.execute(
            delete(PremiumAccountModel).where(
                PremiumAccountModel.customer_id == customer_id
            )
        )


def _subscription_values(subscription: Subscription | None) -> dict[str, Any]:
    return {
        "plan": subscription.plan.value if subscription else None,
        "started_at": subscription.started_at if subscription else None,
        "period_ends_at": subscription.period_ends_at if subscription else None,
        "is_cancelled": subscription.is_cancelled if subscription else None,
        "is_past_due": subscription.is_past_due if subscription else None,
    }


def _account_from_model(model: PremiumAccountModel) -> PremiumAccount:
    subscription = None
    # The database stores all of these or none.
    if model.plan and model.started_at and model.period_ends_at:
        subscription = Subscription(
            plan=Plan(model.plan),
            started_at=model.started_at,
            period_ends_at=model.period_ends_at,
            is_cancelled=bool(model.is_cancelled),
            is_past_due=bool(model.is_past_due),
        )
    return PremiumAccount(
        user_id=UserId(model.user_id),
        customer_id=model.customer_id,
        subscription=subscription,
    )
