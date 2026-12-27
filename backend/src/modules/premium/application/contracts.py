from dataclasses import dataclass
from typing import Protocol

from src.modules.premium.domain import Plan, PlanPrice, Subscription


@dataclass(frozen=True, slots=True)
class PaymentMessage:
    """Tells only that something about a customer has changed.

    Messages can arrive twice and in the wrong order, so what they say about the
    subscription is not used. It is read anew instead.
    """

    customer_id: str
    is_customer_deleted: bool = False


class PaymentService(Protocol):
    """The company that takes the money.

    Every method raises ``PaymentsUnavailableError`` when it does not answer.
    """

    async def list_prices(self) -> list[PlanPrice]: ...

    async def create_customer(self) -> str:
        """Return the id under which the payment service knows someone from now on."""
        ...

    async def delete_customer(self, customer_id: str) -> None:
        """End the subscription at once and delete what is stored of the customer."""
        ...

    async def find_subscription(self, customer_id: str) -> Subscription | None:
        """The one that gives Premium, or None if there is no such."""
        ...

    async def start_checkout(self, customer_id: str, plan: Plan) -> str:
        """Return the address of the page where the customer pays."""
        ...

    async def open_portal(self, customer_id: str) -> str:
        """Return the address of the page where the customer changes the subscription."""
        ...

    def read_message(self, body: bytes, signature: str) -> PaymentMessage | None:
        """None for a message that changes nothing here.

        Raises ``InvalidPaymentMessageError`` if someone else sent it.
        """
        ...
