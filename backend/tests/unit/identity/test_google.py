"""The talk with Google, against a stand-in for its token endpoint."""

import asyncio
from collections.abc import Callable
from datetime import UTC, datetime, timedelta
from urllib.parse import parse_qs, parse_qsl, urlsplit

import httpx
import jwt
import pytest

from src.modules.identity.application.exceptions import GoogleSignInError
from src.modules.identity.domain.value_objects.email import Email
from src.modules.identity.domain.value_objects.google_identity import GoogleIdentity
from src.modules.identity.infrastructure.google import TOKEN_URL, GoogleOpenIdConnect

CALLBACK = "https://cubiland.test/api/v1/auth/google/callback"


def _claims(**changes: object) -> dict[str, object]:
    return {
        "iss": "https://accounts.google.com",
        "aud": "client",
        "sub": "1097",
        "exp": datetime.now(UTC) + timedelta(hours=1),
        "nonce": "nonce",
        "email": "Marta@Example.com",
        "email_verified": True,
        **changes,
    }


def _identify(
    answer: Callable[[httpx.Request], httpx.Response],
) -> GoogleIdentity:
    google = GoogleOpenIdConnect(
        "client", "secret", CALLBACK, httpx.MockTransport(answer)
    )
    return asyncio.run(google.identify("code", nonce="nonce", code_verifier="verifier"))


def _with(claims: dict[str, object]) -> Callable[[httpx.Request], httpx.Response]:
    token = jwt.encode(claims, "a key of Google that is not known here", "HS256")
    return lambda _request: httpx.Response(200, json={"id_token": token})


def test_the_page_of_google_is_asked_only_for_the_address() -> None:
    google = GoogleOpenIdConnect("client", "secret", CALLBACK)

    url = urlsplit(
        google.authorization_url(state="s", nonce="n", code_challenge="challenge")
    )

    assert url.netloc == "accounts.google.com"
    assert dict(parse_qsl(url.query)) == {
        "client_id": "client",
        "redirect_uri": CALLBACK,
        "response_type": "code",
        "scope": "openid email",
        "state": "s",
        "nonce": "n",
        "code_challenge": "challenge",
        "code_challenge_method": "S256",
        "prompt": "select_account",
    }


def test_the_code_is_exchanged_for_an_identity() -> None:
    requests: list[httpx.Request] = []

    def answer(request: httpx.Request) -> httpx.Response:
        requests.append(request)
        return _with(_claims())(request)

    identity = _identify(answer)

    assert identity == GoogleIdentity("1097", Email("marta@example.com"))
    assert str(requests[0].url) == TOKEN_URL
    assert parse_qs(requests[0].content.decode()) == {
        "grant_type": ["authorization_code"],
        "code": ["code"],
        "code_verifier": ["verifier"],
        "client_id": ["client"],
        "client_secret": ["secret"],
        "redirect_uri": [CALLBACK],
    }


@pytest.mark.parametrize(
    "changes",
    [
        {"iss": "accounts.google.com"},
        {"email_verified": "true"},
    ],
)
def test_what_google_may_send_is_accepted(changes: dict[str, object]) -> None:
    assert _identify(_with(_claims(**changes))).subject == "1097"


def test_the_clock_of_google_may_be_a_little_behind() -> None:
    claims = _claims(exp=datetime.now(UTC) - timedelta(seconds=5))

    assert _identify(_with(claims)).subject == "1097"


@pytest.mark.parametrize(
    "changes",
    [
        {"iss": "https://accounts.example.com"},
        {"aud": "another-app"},
        {"exp": datetime(2026, 1, 1, tzinfo=UTC)},
        {"nonce": "that of another sign-in"},
        {"nonce": None},
        {"email_verified": False},
        {"email_verified": "false"},
        {"email": None},
        {"email": "not an address"},
    ],
)
def test_other_identities_are_refused(changes: dict[str, object]) -> None:
    with pytest.raises(GoogleSignInError):
        _identify(_with(_claims(**changes)))


@pytest.mark.parametrize(
    "response",
    [
        httpx.Response(400, json={"error": "invalid_grant"}),
        httpx.Response(200, json={"access_token": "only"}),
        httpx.Response(200, json=["a list"]),
        httpx.Response(200, text="no JSON"),
        httpx.Response(200, json={"id_token": "no.token"}),
    ],
)
def test_answers_without_a_token_are_refused(response: httpx.Response) -> None:
    with pytest.raises(GoogleSignInError):
        _identify(lambda _request: response)


def test_google_can_be_out_of_reach() -> None:
    def fail(request: httpx.Request) -> httpx.Response:
        raise httpx.ConnectTimeout("too late", request=request)

    with pytest.raises(GoogleSignInError):
        _identify(fail)
