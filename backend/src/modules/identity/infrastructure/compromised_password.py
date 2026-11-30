import hashlib

import httpx

from src.core.config import settings
from src.modules.identity.domain.exceptions import (
    CompromisedPasswordCheckUnavailableError,
)


class PwnedPasswordsChecker:
    def __init__(
        self,
        *,
        base_url: str | None = None,
        timeout_seconds: float | None = None,
        transport: httpx.AsyncBaseTransport | None = None,
    ) -> None:
        self._base_url = base_url or settings.compromised_password_api_url
        self._timeout = timeout_seconds or (
            settings.compromised_password_timeout_seconds
        )
        self._transport = transport

    async def is_compromised(self, password: str) -> bool:
        digest = hashlib.sha1(password.encode("utf-8")).hexdigest().upper()
        prefix, suffix = digest[:5], digest[5:]

        try:
            async with httpx.AsyncClient(
                timeout=httpx.Timeout(self._timeout),
                transport=self._transport,
            ) as client:
                response = await client.get(
                    f"{self._base_url}{prefix}",
                    headers={
                        "Accept": "text/plain",
                        "User-Agent": "Cubiland-Backend",
                        "Add-Padding": "true",
                    },
                )
        except (httpx.TimeoutException, httpx.NetworkError) as error:
            raise CompromisedPasswordCheckUnavailableError(
                "Compromised-password service is unavailable."
            ) from error

        if response.status_code != 200:
            raise CompromisedPasswordCheckUnavailableError(
                "Compromised-password service returned an error."
            )

        for line in response.text.splitlines():
            parts = line.strip().split(":")
            if len(parts) != 2:
                raise CompromisedPasswordCheckUnavailableError(
                    "Compromised-password service returned malformed data."
                )
            candidate, count = parts
            if candidate.upper() == suffix:
                try:
                    return int(count) > 0
                except ValueError as error:
                    raise CompromisedPasswordCheckUnavailableError(
                        "Compromised-password service returned malformed data."
                    ) from error
        return False
