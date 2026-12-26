"""Cross-module wiring for uploaded images.

Media stores them, and other modules refer to them: a profile by its picture, a
lesson by the address in an image block. Only this module knows both sides, so
the queries that find such references are written here. A module that refers to
images needs one in ``REFERENCES``, or its images are deleted after a day.
"""

from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from functools import lru_cache
from typing import Annotated
from uuid import UUID

import boto3
from botocore.config import Config
from fastapi import APIRouter, Depends
from sqlalchemy import Text, cast, exists
from sqlalchemy.ext.asyncio import AsyncSession

from src.composition.user_profiles import admin_id, current_user_id
from src.core.config import settings
from src.infrastructure.database.session import get_session
from src.modules.learning.infrastructure.models import LessonModel
from src.modules.media.application.exceptions import (
    InvalidImageError,
    StorageUnavailableError,
)
from src.modules.media.application.media_service import MediaService
from src.modules.media.domain import MediaKind
from src.modules.media.infrastructure.image_processor import PillowImageProcessor
from src.modules.media.infrastructure.models import MediaAssetModel
from src.modules.media.infrastructure.s3_storage import S3ObjectStorage
from src.modules.media.infrastructure.unit_of_work import SqlAlchemyMediaUnitOfWork
from src.modules.media.presentation.router import build_router
from src.modules.user_profiles.application.avatar_service import AvatarService
from src.modules.user_profiles.application.exceptions import (
    InvalidPictureError,
    PicturesUnavailableError,
)
from src.modules.user_profiles.infrastructure.models import UserProfileModel
from src.modules.user_profiles.infrastructure.unit_of_work import (
    SqlAlchemyUserProfilesUnitOfWork,
)
from src.modules.user_profiles.presentation.router import (
    build_router as build_profiles_router,
)
from src.shared.clock import SystemClock

REFERENCES = (
    exists().where(UserProfileModel.avatar_media_id == MediaAssetModel.id),
    exists().where(
        cast(LessonModel.content, Text).contains(cast(MediaAssetModel.id, Text))
    ),
)


@lru_cache
def object_storage() -> S3ObjectStorage | None:
    """The bucket of the settings, or None without one."""
    if (
        settings.s3_endpoint is None
        or settings.s3_bucket is None
        or settings.s3_access_key_id is None
        or settings.s3_secret_access_key is None
    ):
        return None
    client = boto3.client(
        "s3",
        endpoint_url=settings.s3_endpoint,
        region_name=settings.s3_region,
        aws_access_key_id=settings.s3_access_key_id.get_secret_value(),
        aws_secret_access_key=settings.s3_secret_access_key.get_secret_value(),
        config=Config(
            connect_timeout=5,
            read_timeout=10,
            retries={"total_max_attempts": 2},
            # The host name of a bucket needs a certificate that not every
            # provider has, and the checksums are an addition of Amazon's.
            s3={"addressing_style": "path"},
            request_checksum_calculation="when_required",
            response_checksum_validation="when_required",
        ),
    )
    return S3ObjectStorage(client, settings.s3_bucket)


def build_media_service(session: AsyncSession) -> MediaService:
    return MediaService(
        SqlAlchemyMediaUnitOfWork(session, REFERENCES),
        object_storage(),
        PillowImageProcessor(),
        SystemClock(),
    )


@asynccontextmanager
async def open_media() -> AsyncIterator[MediaService]:
    """The service with a connection of its own, for a task."""
    # Imported lazily, as in the Celery tasks.
    from src.infrastructure.database.engine import SessionFactory, engine

    try:
        async with SessionFactory() as session:
            yield build_media_service(session)
    finally:
        # The connections belong to the event loop of this run.
        await engine.dispose()


class MediaPictureStore:
    """Implements the port of User Profiles with Media."""

    def __init__(self, media: MediaService) -> None:
        self._media = media

    @property
    def is_available(self) -> bool:
        return self._media.is_available

    async def store(self, data: bytes) -> UUID:
        try:
            return (await self._media.store(MediaKind.PROFILE_PICTURE, data)).id
        except InvalidImageError:
            raise InvalidPictureError() from None
        except StorageUnavailableError:
            raise PicturesUnavailableError() from None


async def get_media_service(
    session: Annotated[AsyncSession, Depends(get_session)],
) -> MediaService:
    return build_media_service(session)


async def get_avatar_service(
    session: Annotated[AsyncSession, Depends(get_session)],
    media: Annotated[MediaService, Depends(get_media_service)],
) -> AvatarService:
    return AvatarService(
        SqlAlchemyUserProfilesUnitOfWork(session), MediaPictureStore(media)
    )


def build_media_router() -> APIRouter:
    return build_router(admin_id, get_media_service)


def build_user_profiles_router() -> APIRouter:
    return build_profiles_router(current_user_id, get_avatar_service)
