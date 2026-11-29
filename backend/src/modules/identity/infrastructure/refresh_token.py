import hashlib
import secrets


class SecureRefreshTokenService:
    def generate(self) -> str:
        return secrets.token_urlsafe(48)

    def hash(self, refresh_token: str) -> str:
        return hashlib.sha256(refresh_token.encode("utf-8")).hexdigest()
