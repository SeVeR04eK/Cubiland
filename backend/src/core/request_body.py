from typing import Any

from fastapi import HTTPException, Request, status

# Nginx refuses larger bodies before they reach the API.
MAX_IMAGE_BYTES = 1_000_000

IMAGE_BODY: dict[str, Any] = {
    "requestBody": {
        "required": True,
        "content": {
            media_type: {"schema": {"type": "string", "format": "binary"}}
            for media_type in ("image/jpeg", "image/png", "image/webp")
        },
    }
}
"""``openapi_extra`` of a route that calls ``read_image``."""


async def read_image(request: Request) -> bytes:
    """Read an image that is the whole body of the request."""
    data = bytearray()
    async for chunk in request.stream():
        data += chunk
        # Not after reading it all: Content-Length may be missing or wrong.
        if len(data) > MAX_IMAGE_BYTES:
            raise HTTPException(status_code=status.HTTP_413_CONTENT_TOO_LARGE)
    return bytes(data)
