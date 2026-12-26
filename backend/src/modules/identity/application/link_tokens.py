"""Tokens in the links of emails. Only their hash is stored."""

import hashlib
import secrets


def new_link_token() -> str:
    return secrets.token_urlsafe(32)


def link_token_hash(raw_token: str) -> str:
    return hashlib.sha256(raw_token.encode("utf-8")).hexdigest()
