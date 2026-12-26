import asyncio
from datetime import UTC, datetime, timedelta
from uuid import uuid4

import jwt
import pytest
from fastapi import HTTPException

from src.modules.identity.domain.entities.refresh_session import RefreshSession
from src.modules.identity.domain.exceptions import InvalidAccessTokenError
from src.modules.identity.domain.value_objects.role import Role
from src.modules.identity.infrastructure.token_service import JwtAccessTokenService
from src.modules.identity.presentation.dependencies import (
    AuthenticatedUser,
    require_role,
)
from src.shared.domain import UserId
from tests.unit.identity.fakes import FAMILY_ID, NOW, USER_ID


def test_access_token_has_documented_claims_and_rejects_malformed_claim_types() -> None:
    token_service = JwtAccessTokenService(
        "test-secret-that-is-at-least-thirty-two-bytes",
        "cubiland",
        "cubiland-api",
        timedelta(minutes=15),
    )
    token = token_service.create_access_token(USER_ID, str(uuid4()))
    claims = token_service.decode_access_token(token)

    assert {"sub", "sid", "iss", "aud", "iat", "exp", "jti"} <= claims.keys()
    assert "roles" not in claims

    now = datetime.now(UTC)
    valid_claims = {
        "sub": str(USER_ID.value),
        "sid": str(uuid4()),
        "iss": "cubiland",
        "aud": "cubiland-api",
        "iat": int(now.timestamp()),
        "exp": int((now + timedelta(minutes=15)).timestamp()),
        "jti": str(uuid4()),
    }
    valid = jwt.encode(
        valid_claims,
        "test-secret-that-is-at-least-thirty-two-bytes",
        algorithm="HS256",
    )
    assert token_service.decode_access_token(valid)["sid"] == valid_claims["sid"]

    malformed = jwt.encode(
        {**valid_claims, "sid": 42},
        "test-secret-that-is-at-least-thirty-two-bytes",
        algorithm="HS256",
    )
    with pytest.raises(InvalidAccessTokenError):
        token_service.decode_access_token(malformed)

    expired = jwt.encode(
        {
            "sub": str(USER_ID.value),
            "sid": str(uuid4()),
            "iss": "cubiland",
            "aud": "cubiland-api",
            "iat": int((NOW - timedelta(minutes=16)).timestamp()),
            "exp": int((NOW - timedelta(minutes=1)).timestamp()),
            "jti": str(uuid4()),
        },
        "test-secret-that-is-at-least-thirty-two-bytes",
        algorithm="HS256",
    )
    with pytest.raises(InvalidAccessTokenError):
        token_service.decode_access_token(expired)

    invalid_signature = JwtAccessTokenService(
        "another-test-secret-that-is-at-least-thirty-two-bytes",
        "cubiland",
        "cubiland-api",
        timedelta(minutes=15),
    )
    with pytest.raises(InvalidAccessTokenError):
        invalid_signature.decode_access_token(token)


@pytest.mark.parametrize(
    ("owner", "revoked", "expires", "expected"),
    [
        (USER_ID, None, NOW + timedelta(seconds=1), True),
        (UserId.new(), None, NOW + timedelta(seconds=1), False),
        (USER_ID, NOW - timedelta(seconds=1), NOW + timedelta(seconds=1), False),
        (USER_ID, None, NOW, False),
    ],
)
def test_access_session_must_match_owner_and_be_active(
    owner: UserId,
    revoked: datetime | None,
    expires: datetime,
    expected: bool,
) -> None:
    session = RefreshSession(
        uuid4(),
        owner,
        "token-hash",
        FAMILY_ID,
        expires,
        created_at=NOW - timedelta(days=1),
        revoked_at=revoked,
    )

    assert session.is_valid_for(USER_ID, at=NOW) is expected


def test_require_role_accepts_matching_postgres_loaded_role() -> None:
    user = AuthenticatedUser(id=USER_ID, roles=(Role.ADMIN,), session_id=uuid4())
    dependency = require_role(Role.ADMIN)

    assert asyncio.run(dependency(user)) is user


def test_require_role_rejects_missing_required_role() -> None:
    user = AuthenticatedUser(id=USER_ID, roles=(Role.USER,), session_id=uuid4())
    dependency = require_role(Role.ADMIN)

    with pytest.raises(HTTPException) as error:
        asyncio.run(dependency(user))

    assert error.value.status_code == 403
