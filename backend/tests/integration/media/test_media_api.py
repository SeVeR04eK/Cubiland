"""Uploaded images against PostgreSQL, with a storage in memory."""

from collections.abc import AsyncIterator
from datetime import timedelta
from io import BytesIO
from uuid import UUID, uuid4

import httpx2
import pytest
from PIL import Image
from sqlalchemy import delete, func, select, update
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from src.composition.media import REFERENCES, get_media_service
from src.core.rate_limiting import limiter
from src.core.request_body import MAX_IMAGE_BYTES
from src.infrastructure.database.session import get_session
from src.main import api_app
from src.modules.identity.domain.value_objects.role import Role
from src.modules.identity.infrastructure.models import UserModel
from src.modules.identity.presentation.dependencies import (
    AuthenticatedUser,
    get_current_user,
)
from src.modules.learning.infrastructure.models import LessonModel
from src.modules.media.application.media_service import MediaService
from src.modules.media.infrastructure.image_processor import PillowImageProcessor
from src.modules.media.infrastructure.models import MediaAssetModel
from src.modules.media.infrastructure.unit_of_work import SqlAlchemyMediaUnitOfWork
from src.modules.user_profiles.domain import Username, UserProfile
from src.modules.user_profiles.infrastructure.unit_of_work import (
    SqlAlchemyUserProfilesUnitOfWork,
)
from src.shared.domain import UserId
from tests.integration.learning.test_course_content import import_courses
from tests.unit.content_management.builders import course, lesson, section
from tests.unit.media.fakes import NOW, FixedClock, InMemoryStorage
from tests.unit.media.images import picture

type Sessions = async_sessionmaker[AsyncSession]

pytestmark = pytest.mark.anyio

ME = "/api/v1/users/me"
AVATAR = f"{ME}/avatar"


class Api:
    """The API for one administrator, who has a profile."""

    def __init__(self, client: httpx2.AsyncClient, sessions: Sessions) -> None:
        self.client = client
        self.sessions = sessions
        self.user_id = UserId.new()
        self.storage: InMemoryStorage | None = InMemoryStorage()
        self.clock = FixedClock()

    def media(self, session: AsyncSession) -> MediaService:
        return MediaService(
            SqlAlchemyMediaUnitOfWork(session, REFERENCES),
            self.storage,
            PillowImageProcessor(),
            self.clock,
        )

    async def delete_unused(self) -> int:
        async with self.sessions() as session:
            return await self.media(session).delete_unused()

    async def count_assets(self) -> int:
        async with self.sessions() as session:
            count = await session.scalar(select(func.count(MediaAssetModel.id)))
        return count or 0


@pytest.fixture
async def api(isolated_session_factory: Sessions) -> AsyncIterator[Api]:
    transport = httpx2.ASGITransport(app=api_app)
    async with httpx2.AsyncClient(transport=transport, base_url="http://test") as http:
        api = Api(http, isolated_session_factory)

        async def session() -> AsyncIterator[AsyncSession]:
            async with isolated_session_factory() as opened:
                yield opened

        async def media() -> AsyncIterator[MediaService]:
            async with isolated_session_factory() as opened:
                yield api.media(opened)

        async with isolated_session_factory() as opened, opened.begin():
            opened.add(
                UserModel(
                    id=api.user_id.value,
                    email=f"{uuid4()}@example.com",
                    password_hash="hash",
                    created_at=NOW,
                    updated_at=NOW,
                )
            )
        async with isolated_session_factory() as opened:
            async with SqlAlchemyUserProfilesUnitOfWork(opened).transaction() as work:
                await work.profiles.add(
                    UserProfile.create(api.user_id, Username("player_one"), "Player")
                )
        api_app.dependency_overrides[get_session] = session
        api_app.dependency_overrides[get_media_service] = media
        api_app.dependency_overrides[get_current_user] = lambda: AuthenticatedUser(
            id=api.user_id, roles=(Role.USER, Role.ADMIN), session_id=uuid4()
        )
        limiter.reset()
        try:
            yield api
        finally:
            limiter.reset()
            for dependency in (get_session, get_media_service, get_current_user):
                api_app.dependency_overrides.pop(dependency, None)


async def test_a_picture_is_uploaded_shown_and_removed(api: Api) -> None:
    assert (await api.client.get(ME)).json()["avatar_media_id"] is None

    response = await api.client.put(AVATAR, content=picture())

    assert response.status_code == 200
    media_id = response.json()["avatar_media_id"]
    assert (await api.client.get(ME)).json()["avatar_media_id"] == media_id
    image = await api.client.get(f"/api/v1/media/{media_id}")
    assert image.headers["content-type"] == "image/webp"
    assert image.headers["cache-control"] == "public, max-age=31536000, immutable"
    assert Image.open(BytesIO(image.content)).size == (384, 384)

    response = await api.client.delete(AVATAR)
    assert response.json()["avatar_media_id"] is None


@pytest.mark.parametrize(
    ("content", "status"),
    [(b"hello", 422), (b"x" * (MAX_IMAGE_BYTES + 1), 413)],
    ids=["no image", "too large"],
)
async def test_a_file_that_is_refused_changes_nothing(
    api: Api, content: bytes, status: int
) -> None:
    before = (await api.client.put(AVATAR, content=picture())).json()

    assert (await api.client.put(AVATAR, content=content)).status_code == status

    assert (await api.client.get(ME)).json() == before


async def test_pictures_are_not_offered_without_a_storage(api: Api) -> None:
    assert (await api.client.get(ME)).json()["is_avatar_editable"] is True

    api.storage = None

    assert (await api.client.get(ME)).json()["is_avatar_editable"] is False
    response = await api.client.put(AVATAR, content=picture())
    assert response.status_code == 503


async def test_an_unknown_image_is_not_found(api: Api) -> None:
    assert (await api.client.get(f"/api/v1/media/{uuid4()}")).status_code == 404


async def test_a_replaced_picture_is_deleted_and_the_present_one_kept(api: Api) -> None:
    first = (await api.client.put(AVATAR, content=picture())).json()["avatar_media_id"]
    second = (await api.client.put(AVATAR, content=picture())).json()["avatar_media_id"]
    api.clock.current += timedelta(days=2)

    assert await api.delete_unused() == 1

    assert (await api.client.get(f"/api/v1/media/{first}")).status_code == 404
    assert (await api.client.get(f"/api/v1/media/{second}")).status_code == 200
    assert await api.count_assets() == 1


async def test_the_picture_goes_with_the_account(api: Api) -> None:
    await api.client.put(AVATAR, content=picture())
    async with api.sessions() as session, session.begin():
        await session.execute(
            delete(UserModel).where(UserModel.id == api.user_id.value)
        )
    api.clock.current += timedelta(days=2)

    assert await api.delete_unused() == 1
    assert api.storage is not None and not api.storage.files


async def test_a_lesson_keeps_its_images(api: Api) -> None:
    await import_courses(api.sessions, course(section(lesson())))
    response = await api.client.post("/api/v1/admin/media", content=picture())
    assert response.status_code == 201
    src = response.json()["src"]
    await api.client.post("/api/v1/admin/media", content=picture())
    async with api.sessions() as session, session.begin():
        content = (await session.scalars(select(LessonModel.content))).first()
        assert content is not None
        block = {"type": "image", "src": src, "alt": "A cube", "caption": None}
        await session.execute(
            update(LessonModel).values(content=content | {"blocks": [block]})
        )
    api.clock.current += timedelta(days=2)

    assert await api.delete_unused() == 1

    assert (await api.client.get(f"/api/v1{src}")).status_code == 200
    assert await api.count_assets() == 1
    assert UUID(src.removeprefix("/media/"))
