from datetime import UTC, datetime, timedelta
from uuid import UUID, uuid4

import jwt
from jwt import InvalidTokenError

from src.modules.identity.domain.exceptions import (
    InvalidAccessTokenError,
)
from src.modules.identity.domain.value_objects.user_id import UserId


class JwtAccessTokenService:
    def __init__(
        self,
        secret: str,
        issuer: str,
        audience: str,
        lifetime: timedelta,
    ) -> None:
        self._secret = secret
        self._issuer = issuer
        self._audience = audience
        self._lifetime = lifetime

    def create_access_token(
        self,
        user_id: UserId,
        session_id: str,
    ) -> str:
        now = datetime.now(UTC)
        payload = {
            "sub": str(user_id.value),
            "sid": session_id,
            "iss": self._issuer,
            "aud": self._audience,
            "iat": int(now.timestamp()),
            "exp": int((now + self._lifetime).timestamp()),
            "jti": str(uuid4()),
        }
        return jwt.encode(payload, self._secret, algorithm="HS256")

    def decode_access_token(self, token: str) -> dict[str, object]:
        try:
            payload = jwt.decode(
                token,
                self._secret,
                algorithms=["HS256"],
                issuer=self._issuer,
                audience=self._audience,
                options={"require": ["sub", "sid", "iss", "aud", "iat", "exp", "jti"]},
            )
        except InvalidTokenError as error:
            raise InvalidAccessTokenError("Access token is invalid.") from error
        # PyJWT checks signature, expiry, issuer and audience but not claim
        # types; this service only issues UUIDv4 strings and integer timestamps.
        if (
            type(payload.get("sub")) is not str
            or type(payload.get("sid")) is not str
            or type(payload.get("jti")) is not str
            or type(payload.get("iat")) is not int
            or type(payload.get("exp")) is not int
            or type(payload.get("iss")) is not str
            or type(payload.get("aud")) is not str
        ):
            raise InvalidAccessTokenError("Access token claims are invalid.")
        try:
            if UUID(str(payload["sub"])).version != 4:
                raise ValueError
            if UUID(str(payload["sid"])).version != 4:
                raise ValueError
            if UUID(str(payload["jti"])).version != 4:
                raise ValueError
        except ValueError as error:
            raise InvalidAccessTokenError("Access token claims are invalid.") from error
        return payload
