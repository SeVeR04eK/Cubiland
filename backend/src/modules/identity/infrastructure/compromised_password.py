import hashlib

import httpx

from src.core.config import settings
from src.modules.identity.domain.exceptions import (
    CompromisedPasswordCheckUnavailableError,
)


class PwnedPasswordsChecker:
    """Check passwords against the Pwned Passwords range API (k-anonymity).

    Only the first 5 hex characters of the SHA-1 digest are sent. The service
    answers with every matching suffix, and the comparison happens locally.
    Any transport or format problem raises CompromisedPasswordCheckUnavailable
    rather than treating the password as safe.
    """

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
                        # Pads the response with fake zero-count entries, so
                        # its size does not reveal the prefix's match count.
                        "Add-Padding": "true",
                    },
                )
                response_text = response.text
        except httpx.RequestError as error:
            raise CompromisedPasswordCheckUnavailableError(
                "Compromised-password service is unavailable."
            ) from error

        if response.status_code != 200:
            raise CompromisedPasswordCheckUnavailableError(
                "Compromised-password service returned an error."
            )

        lines = response_text.splitlines()
        if not lines:
            raise CompromisedPasswordCheckUnavailableError(
                "Compromised-password service returned malformed data."
            )
        for line in lines:
            parts = line.strip().split(":")
            if len(parts) != 2:
                raise CompromisedPasswordCheckUnavailableError(
                    "Compromised-password service returned malformed data."
                )
            candidate, count = parts
            if len(candidate) != 35 or any(
                character not in "0123456789ABCDEFabcdef" for character in candidate
            ):
                raise CompromisedPasswordCheckUnavailableError(
                    "Compromised-password service returned malformed data."
                )
            if candidate.upper() == suffix:
                try:
                    parsed_count = int(count)
                except ValueError as error:
                    raise CompromisedPasswordCheckUnavailableError(
                        "Compromised-password service returned malformed data."
                    ) from error
                if parsed_count < 0:
                    raise CompromisedPasswordCheckUnavailableError(
                        "Compromised-password service returned malformed data."
                    )
                # Padding entries have count 0 and do not count as a breach.
                return parsed_count > 0
            # Non-matching lines are validated too, so a malformed or spoofed
            # response is rejected instead of passing as "not found".
            try:
                parsed_count = int(count)
            except ValueError as error:
                raise CompromisedPasswordCheckUnavailableError(
                    "Compromised-password service returned malformed data."
                ) from error
            if parsed_count < 0:
                raise CompromisedPasswordCheckUnavailableError(
                    "Compromised-password service returned malformed data."
                )
        return False
