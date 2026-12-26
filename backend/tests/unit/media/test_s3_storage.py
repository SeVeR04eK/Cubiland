from io import BytesIO

import boto3
import pytest
from botocore.response import StreamingBody
from botocore.stub import Stubber

from src.modules.media.application.exceptions import StorageUnavailableError
from src.modules.media.infrastructure.s3_storage import S3ObjectStorage

pytestmark = pytest.mark.anyio

OBJECT = {"Bucket": "media", "Key": "a.webp"}


@pytest.fixture
def stub() -> Stubber:
    client = boto3.client(
        "s3",
        region_name="us-east-1",
        aws_access_key_id="key",
        aws_secret_access_key="secret",
    )
    return Stubber(client)


async def test_objects_are_written_read_and_deleted(stub: Stubber) -> None:
    stub.add_response(
        "put_object", {}, OBJECT | {"Body": b"data", "ContentType": "image/webp"}
    )
    stub.add_response(
        "get_object", {"Body": StreamingBody(BytesIO(b"data"), 4)}, OBJECT
    )
    stub.add_response("delete_object", {}, OBJECT)
    storage = S3ObjectStorage(stub.client, "media")

    with stub:
        await storage.put("a.webp", b"data")
        assert await storage.get("a.webp") == b"data"
        await storage.delete("a.webp")
        stub.assert_no_pending_responses()


async def test_a_missing_object_is_no_failure(stub: Stubber) -> None:
    stub.add_client_error("get_object", "NoSuchKey", http_status_code=404)
    with stub:
        assert await S3ObjectStorage(stub.client, "media").get("a.webp") is None


async def test_every_other_error_means_that_the_storage_is_not_there(
    stub: Stubber,
) -> None:
    for method in ("get_object", "put_object", "delete_object"):
        stub.add_client_error(method, "AccessDenied", http_status_code=403)
    storage = S3ObjectStorage(stub.client, "media")

    with stub:
        for request in (
            storage.get("a.webp"),
            storage.put("a.webp", b"data"),
            storage.delete("a.webp"),
        ):
            with pytest.raises(StorageUnavailableError):
                await request
