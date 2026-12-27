import httpx
import structlog
from pydantic import SecretStr

from src.core.config import Settings, settings
from src.modules.identity.application.contracts import EmailProvider
from src.modules.identity.application.exceptions import (
    EmailDeliveryError,
    PermanentEmailDeliveryError,
)

logger = structlog.get_logger("identity.email")


class ConsoleEmailProvider:
    """Print development-only email content, including its sensitive token."""

    async def send(
        self,
        recipient: str,
        subject: str,
        body: str,
        unsubscribe_url: str | None = None,
    ) -> None:
        try:
            self._write_email(recipient, subject, body)
        except OSError as error:
            logger.error(
                "email_provider_delivery_failed",
                provider="console",
                error_type=type(error).__name__,
            )
            raise EmailDeliveryError() from None

    @staticmethod
    def _write_email(recipient: str, subject: str, body: str) -> None:
        print(
            "\n"
            "========== CUBILAND DEVELOPMENT EMAIL (SENSITIVE) ==========\n"
            f"To: {recipient}\n"
            f"Subject: {subject}\n\n"
            f"{body}\n"
            "============================================================\n",
            flush=True,
        )


class ResendEmailProvider:
    def __init__(
        self,
        api_key: SecretStr,
        sender: str,
    ) -> None:
        self._api_key = api_key
        self._sender = sender

    async def send(
        self,
        recipient: str,
        subject: str,
        body: str,
        unsubscribe_url: str | None = None,
    ) -> None:
        try:
            await self._send(
                {
                    "from": self._sender,
                    "to": [recipient],
                    "subject": subject,
                    "text": body,
                    **_unsubscribe_headers(unsubscribe_url),
                }
            )
        except httpx.HTTPStatusError as error:
            status_code = error.response.status_code
            logger.error(
                "email_provider_delivery_failed",
                provider="resend",
                error_type=type(error).__name__,
            )
            error_type = (
                EmailDeliveryError
                if status_code in (408, 425, 429) or status_code >= 500
                else PermanentEmailDeliveryError
            )
            raise error_type(error_code=f"provider_http_{status_code}") from None
        except (httpx.HTTPError, OSError) as error:
            logger.error(
                "email_provider_delivery_failed",
                provider="resend",
                error_type=type(error).__name__,
            )
            raise EmailDeliveryError(error_code="provider_transport_error") from None

    async def _send(self, email: dict[str, object]) -> None:
        async with httpx.AsyncClient(timeout=10.0) as client:
            response = await client.post(
                "https://api.resend.com/emails",
                headers={
                    "Authorization": f"Bearer {self._api_key.get_secret_value()}",
                    "Content-Type": "application/json",
                },
                json=email,
            )
            response.raise_for_status()
            try:
                payload = response.json()
            except ValueError:
                raise EmailDeliveryError(
                    error_code="invalid_provider_response"
                ) from None
            if (
                not isinstance(payload, dict)
                or not isinstance(payload.get("id"), str)
                or not payload["id"]
            ):
                raise EmailDeliveryError(error_code="invalid_provider_response")


def _unsubscribe_headers(url: str | None) -> dict[str, object]:
    if url is None:
        return {}
    return {
        "headers": {
            "List-Unsubscribe": f"<{url}>",
            "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
        }
    }


def build_email_provider(config: Settings = settings) -> EmailProvider:
    if config.email_provider == "console":
        if config.environment != "development":
            raise ValueError("EMAIL_PROVIDER=console is available only in development.")
        return ConsoleEmailProvider()

    if config.resend_api_key is None or config.email_from is None:
        raise ValueError(
            "RESEND_API_KEY and EMAIL_FROM are required for EMAIL_PROVIDER=resend."
        )
    return ResendEmailProvider(config.resend_api_key, config.email_from)
