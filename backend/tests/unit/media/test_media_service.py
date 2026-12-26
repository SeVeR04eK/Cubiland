from datetime import timedelta
from uuid import uuid4

import pytest

from src.modules.media.application.exceptions import (
    InvalidImageError,
    MediaNotFoundError,
    StorageUnavailableError,
)
from src.modules.media.domain import MediaKind
from tests.unit.media.fakes import NOW, Media

pytestmark = pytest.mark.anyio


async def test_an_image_is_stored_as_it_was_processed() -> None:
    media = Media()

    asset = await media.service.store(MediaKind.PROFILE_PICTURE, b"image")

    assert media.storage.files == {
        f"profile-picture/{asset.id}.webp": b"image as PROFILE_PICTURE"
    }
    assert asset.size == len(b"image as PROFILE_PICTURE")
    assert asset.created_at == NOW
    assert await media.service.read(asset.id) == b"image as PROFILE_PICTURE"


async def test_nothing_is_stored_of_a_file_that_is_no_image() -> None:
    media = Media()

    with pytest.raises(InvalidImageError):
        await media.service.store(MediaKind.PROFILE_PICTURE, b"text")

    assert not media.assets.by_id and not media.storage.files


async def test_an_image_is_unknown_without_its_row_or_its_file() -> None:
    media = Media()
    asset = await media.service.store(MediaKind.LESSON_IMAGE, b"image")

    with pytest.raises(MediaNotFoundError):
        await media.service.read(uuid4())
    media.storage.files.clear()
    with pytest.raises(MediaNotFoundError):
        await media.service.read(asset.id)


async def test_a_server_without_storage_takes_no_images() -> None:
    media = Media(has_storage=False)

    assert not media.service.is_available
    with pytest.raises(StorageUnavailableError):
        await media.service.store(MediaKind.PROFILE_PICTURE, b"image")
    assert not media.assets.by_id
    assert await media.service.delete_unused() == 0


async def test_an_upload_that_fails_halfway_is_cleaned_up() -> None:
    media = Media()
    media.storage.is_down = True
    with pytest.raises(StorageUnavailableError):
        await media.service.store(MediaKind.PROFILE_PICTURE, b"image")
    assert len(media.assets.by_id) == 1

    media.storage.is_down = False
    media.clock.current += timedelta(days=2)

    assert await media.service.delete_unused() == 1
    assert not media.assets.by_id


async def test_only_unused_images_are_deleted_and_not_at_once() -> None:
    media = Media()
    used = await media.service.store(MediaKind.PROFILE_PICTURE, b"image 1")
    replaced = await media.service.store(MediaKind.PROFILE_PICTURE, b"image 2")
    media.assets.used.add(used.id)

    media.clock.current = NOW + timedelta(hours=23)
    assert await media.service.delete_unused() == 0

    media.clock.current = NOW + timedelta(hours=25)
    assert await media.service.delete_unused() == 1
    assert set(media.assets.by_id) == {used.id}
    assert list(media.storage.files) == [used.storage_key]
    assert replaced.storage_key not in media.storage.files


async def test_an_image_that_comes_into_use_during_the_deletion_stays(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    media = Media()
    unused = await media.service.store(MediaKind.LESSON_IMAGE, b"image 1")
    restored = await media.service.store(MediaKind.LESSON_IMAGE, b"image 2")
    media.clock.current = NOW + timedelta(days=2)
    delete = media.storage.delete

    async def delete_and_restore(key: str) -> None:
        await delete(key)
        media.assets.used.add(restored.id)

    monkeypatch.setattr(media.storage, "delete", delete_and_restore)

    assert await media.service.delete_unused() == 1
    assert unused.id not in media.assets.by_id
    assert await media.service.read(restored.id)


async def test_the_row_stays_as_long_as_the_file_cannot_be_deleted() -> None:
    media = Media()
    asset = await media.service.store(MediaKind.PROFILE_PICTURE, b"image")
    media.clock.current = NOW + timedelta(days=2)
    media.storage.is_down = True

    with pytest.raises(StorageUnavailableError):
        await media.service.delete_unused()

    assert set(media.assets.by_id) == {asset.id}
