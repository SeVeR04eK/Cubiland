import asyncio
import json
from io import StringIO

from fastapi import FastAPI
from fastapi.exceptions import RequestValidationError
from fastapi.testclient import TestClient
from starlette.exceptions import HTTPException as StarletteHTTPException
from starlette.requests import Request

from src.core.exceptions import (
    http_exception_handler,
    register_exception_handlers,
    request_validation_exception_handler,
    unexpected_exception_handler,
)
from src.core.logging import configure_logging
from src.main import (
    api_app,
    api_router,
    app,
    health_check,
)
from src.modules.identity.presentation.cookies import REFRESH_COOKIE_PATH


def test_application_metadata_and_routes_are_initialized() -> None:
    assert api_app.title == "Cubiland API"
    assert api_router.prefix == "/api/v1"

    client = TestClient(app)
    response = client.get("/health", headers={"Origin": "http://localhost:3000"})

    assert response.status_code == 200
    assert response.json() == {"status": "ok"}
    assert response.headers["access-control-allow-origin"] == "http://localhost:3000"


def test_refresh_cookie_is_sent_to_the_routes_that_need_it() -> None:
    for name in ("refresh", "logout"):
        assert api_app.url_path_for(name).startswith(f"{REFRESH_COOKIE_PATH}/")


def test_openapi_contains_all_identity_authentication_routes() -> None:
    paths = api_app.openapi()["paths"]
    authentication_routes = {
        "/api/v1/auth/register",
        "/api/v1/auth/verify-email",
        "/api/v1/auth/login",
        "/api/v1/auth/refresh",
        "/api/v1/auth/logout",
        "/api/v1/auth/logout-all",
        "/api/v1/auth/password/forgot",
        "/api/v1/auth/password/reset",
    }

    assert authentication_routes <= paths.keys()
    assert all("post" in paths[path] for path in authentication_routes)
    assert "get" in paths["/api/v1/auth/account"]


def test_application_registers_centralized_exception_handlers() -> None:
    assert api_app.exception_handlers[StarletteHTTPException] is http_exception_handler
    assert (
        api_app.exception_handlers[RequestValidationError]
        is request_validation_exception_handler
    )
    assert api_app.exception_handlers[Exception] is unexpected_exception_handler


def test_exception_handlers_can_be_registered_on_another_app() -> None:
    test_app = FastAPI()
    register_exception_handlers(test_app)

    assert test_app.exception_handlers[StarletteHTTPException] is http_exception_handler
    assert test_app.exception_handlers[RequestValidationError] is (
        request_validation_exception_handler
    )
    assert test_app.exception_handlers[Exception] is unexpected_exception_handler


def test_health_endpoint_returns_ok() -> None:
    assert asyncio.run(health_check()) == {"status": "ok"}


def test_http_exceptions_use_the_documented_error_envelope() -> None:
    response = asyncio.run(
        http_exception_handler(
            Request({"type": "http"}),
            StarletteHTTPException(
                status_code=404,
                detail="Course not found.",
            ),
        )
    )

    assert response.status_code == 404
    assert json.loads(response.body) == {
        "error": {
            "code": "NOT_FOUND",
            "message": "The requested resource was not found.",
            "details": [],
        }
    }


def test_validation_errors_include_field_details() -> None:
    exception = RequestValidationError(
        [
            {
                "type": "missing",
                "loc": ("body", "display_name"),
                "msg": "Field required",
                "input": None,
            }
        ]
    )

    response = asyncio.run(
        request_validation_exception_handler(
            Request({"type": "http"}),
            exception,
        )
    )

    assert response.status_code == 422
    assert json.loads(response.body)["error"]["details"] == [
        {"field": "display_name", "message": "Field required"}
    ]


def test_validation_location_removes_only_the_request_marker() -> None:
    exception = RequestValidationError(
        [
            {
                "type": "missing",
                "loc": ("body", "body", "items", 0, "query", "field"),
                "msg": "Field required",
                "input": None,
            }
        ]
    )

    response = asyncio.run(
        request_validation_exception_handler(
            Request({"type": "http"}),
            exception,
        )
    )

    assert json.loads(response.body)["error"]["details"] == [
        {"field": "body.items.0.query.field", "message": "Field required"}
    ]


def test_unexpected_exceptions_return_generic_500_response() -> None:
    output = StringIO()
    configure_logging("development", stream=output)

    exception = RuntimeError("sensitive exception details")

    response = asyncio.run(
        unexpected_exception_handler(
            Request({"type": "http"}),
            exception,
        )
    )

    assert response.status_code == 500
    assert json.loads(response.body) == {
        "error": {
            "code": "INTERNAL_SERVER_ERROR",
            "message": "An unexpected error occurred.",
            "details": [],
        }
    }

    assert "unhandled_application_error" in output.getvalue()
    assert "RuntimeError" in output.getvalue()
    assert "sensitive exception details" not in output.getvalue()


def test_unhandled_server_errors_include_cors_headers() -> None:
    async def raise_unhandled_error() -> None:
        raise RuntimeError("test server error")

    api_app.add_api_route(
        "/_test/unhandled-error",
        raise_unhandled_error,
        include_in_schema=False,
    )
    try:
        response = TestClient(app, raise_server_exceptions=False).get(
            "/_test/unhandled-error",
            headers={"Origin": "http://localhost:3000"},
        )
    finally:
        api_app.router.routes[:] = [
            route
            for route in api_app.router.routes
            if getattr(route, "endpoint", None) is not raise_unhandled_error
        ]

    assert response.status_code == 500
    assert response.headers["access-control-allow-origin"] == "http://localhost:3000"
