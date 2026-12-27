from urllib.parse import urlencode

import httpx
import jwt

from src.modules.identity.application.exceptions import GoogleSignInError
from src.modules.identity.domain.exceptions import InvalidEmailError
from src.modules.identity.domain.value_objects.email import Email
from src.modules.identity.domain.value_objects.google_identity import GoogleIdentity

AUTHORIZATION_URL = "https://accounts.google.com/o/oauth2/v2/auth"
TOKEN_URL = "https://oauth2.googleapis.com/token"
# Google uses both.
ISSUERS = ["https://accounts.google.com", "accounts.google.com"]


class GoogleOpenIdConnect:
    """Asks Google who someone is, with the authorization code flow and PKCE.

    Only the address is asked for, and no token of Google is kept.
    """

    def __init__(
        self,
        client_id: str,
        client_secret: str,
        redirect_url: str,
        transport: httpx.AsyncBaseTransport | None = None,
    ) -> None:
        self._client_id = client_id
        self._client_secret = client_secret
        self._redirect_url = redirect_url
        self._transport = transport

    def authorization_url(self, *, state: str, nonce: str, code_challenge: str) -> str:
        parameters = {
            "client_id": self._client_id,
            "redirect_uri": self._redirect_url,
            "response_type": "code",
            "scope": "openid email",
            "state": state,
            "nonce": nonce,
            "code_challenge": code_challenge,
            "code_challenge_method": "S256",
            # Whoever has several accounts chooses, also after a wrong choice.
            "prompt": "select_account",
        }
        return f"{AUTHORIZATION_URL}?{urlencode(parameters)}"

    async def identify(
        self, code: str, *, nonce: str, code_verifier: str
    ) -> GoogleIdentity:
        id_token = await self._exchange(code, code_verifier)
        try:
            # The token comes from Google itself over TLS and not through the
            # browser, so OpenID Connect does not ask for a check of its signature
            # (Core 1.0, section 3.1.3.7).
            claims = jwt.decode(
                id_token,
                options={
                    "verify_signature": False,
                    "verify_aud": True,
                    "verify_exp": True,
                    "verify_iss": True,
                    "require": ["aud", "exp", "iss", "sub"],
                },
                audience=self._client_id,
                issuer=ISSUERS,
                leeway=30,
            )
        except jwt.InvalidTokenError as error:
            raise GoogleSignInError("Google sent an invalid ID token.") from error

        if claims.get("nonce") != nonce:
            raise GoogleSignInError("The ID token belongs to another sign-in.")
        # Google documents a text, and sends a boolean.
        if claims.get("email_verified") not in (True, "true"):
            raise GoogleSignInError("Google has not confirmed the email address.")
        try:
            return GoogleIdentity(str(claims["sub"]), Email(str(claims.get("email"))))
        except InvalidEmailError as error:
            raise GoogleSignInError("Google sent an invalid email address.") from error

    async def _exchange(self, code: str, code_verifier: str) -> str:
        try:
            async with httpx.AsyncClient(
                timeout=10, transport=self._transport
            ) as client:
                response = await client.post(
                    TOKEN_URL,
                    data={
                        "grant_type": "authorization_code",
                        "code": code,
                        "code_verifier": code_verifier,
                        "client_id": self._client_id,
                        "client_secret": self._client_secret,
                        "redirect_uri": self._redirect_url,
                    },
                )
                response.raise_for_status()
                return str(response.json()["id_token"])
        # A body that is no JSON object, or has no token in it, is of no use either.
        except (httpx.HTTPError, ValueError, KeyError, TypeError) as error:
            raise GoogleSignInError("Google did not accept the code.") from error
