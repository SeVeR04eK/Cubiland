import asyncio
from collections.abc import Callable
from typing import TYPE_CHECKING

import structlog
from botocore.exceptions import BotoCoreError, ClientError

from src.modules.media.application.exceptions import StorageUnavailableError

if TYPE_CHECKING:
    from types_boto3_s3 import S3Client

logger = structlog.get_logger(__name__)


class S3ObjectStorage:
    """A bucket of any S3-compatible provider.

    boto3 waits for its answers, so every call runs in a thread.
    """

    def __init__(self, client: S3Client, bucket: str) -> None:
        self._client = client
        self._bucket = bucket

    async def put(self, key: str, data: bytes) -> None:
        await self._call(
            lambda: self._client.put_object(
                Bucket=self._bucket, Key=key, Body=data, ContentType="image/webp"
            )
        )

    async def get(self, key: str) -> bytes | None:
        def read() -> bytes | None:
            try:
                answer = self._client.get_object(Bucket=self._bucket, Key=key)
            except self._client.exceptions.NoSuchKey:
                return None
            return answer["Body"].read()

        return await self._call(read)

    async def delete(self, key: str) -> None:
        await self._call(
            lambda: self._client.delete_object(Bucket=self._bucket, Key=key)
        )

    async def _call[T](self, request: Callable[[], T]) -> T:
        try:
            return await asyncio.to_thread(request)
        except (BotoCoreError, ClientError) as error:
            logger.error("object_storage_failed", error=str(error))
            raise StorageUnavailableError() from error
