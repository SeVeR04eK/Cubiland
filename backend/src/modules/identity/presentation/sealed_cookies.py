import base64
import hashlib
import json

from cryptography.fernet import Fernet, InvalidToken

from src.shared.clock import Clock


class FernetSeal:
    """Keeps what a browser holds for the server unreadable and unchangeable.

    ``purpose`` separates the keys, so that a cookie is of no use as another one.
    """

    def __init__(self, secret: str, purpose: str, lifetime: int, clock: Clock) -> None:
        key = hashlib.sha256(f"cubiland-{purpose}-v1\0{secret}".encode()).digest()
        self._fernet = Fernet(base64.urlsafe_b64encode(key))
        self._lifetime = lifetime
        self._clock = clock

    def close(self, content: dict[str, str]) -> str:
        now = int(self._clock.now().timestamp())
        return self._fernet.encrypt_at_time(json.dumps(content).encode(), now).decode()

    def open(self, sealed: str | None) -> dict[str, str] | None:
        """Return the content, or None if it is too old or not from here."""
        if not sealed:
            return None
        now = int(self._clock.now().timestamp())
        try:
            content = self._fernet.decrypt_at_time(sealed, self._lifetime, now)
        except InvalidToken:
            return None
        opened: dict[str, str] = json.loads(content)
        return opened
