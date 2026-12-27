from collections.abc import Awaitable, Callable
from typing import Annotated
from uuid import UUID
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends, HTTPException, Query, status

from src.core.schema_types import TimeZoneName
from src.modules.learning.application.course_service import CourseService
from src.modules.learning.application.exceptions import (
    ContentNotAvailableError,
    LessonLockedError,
    PremiumNeededError,
)
from src.modules.learning.application.progress_service import LearningProgressService
from src.modules.learning.presentation.dependencies import (
    get_course_service,
    get_learning_progress_service,
)
from src.modules.learning.presentation.schemas import (
    CourseListResponse,
    CourseOutlineResponse,
    CourseProgressListResponse,
    CourseProgressResponse,
    CourseResponse,
    LearningStreakResponse,
    LessonListResponse,
    LessonProgressResponse,
    LessonResponse,
    LessonSummaryResponse,
    LessonVideoResponse,
    PaginationResponse,
    SectionListResponse,
    SectionResponse,
)
from src.shared.domain import UserId

type CurrentUserIdDependency = Callable[..., Awaitable[UserId]]
type HasPremiumDependency = Callable[..., Awaitable[bool]]
type Service = Annotated[CourseService, Depends(get_course_service)]
type ProgressService = Annotated[
    LearningProgressService, Depends(get_learning_progress_service)
]

# Signed-out visitors can read published courses. Everything that belongs to a
# user is added in build_router.
public_router = APIRouter()


@public_router.get("/courses")
async def list_courses(
    service: Service,
    limit: Annotated[int, Query(ge=1, le=100)] = 20,
    # The upper bound is PostgreSQL's bigint, which OFFSET is sent as.
    offset: Annotated[int, Query(ge=0, le=2**63 - 1)] = 0,
) -> CourseListResponse:
    page = await service.list_courses(limit=limit, offset=offset)
    return CourseListResponse(
        items=[CourseOutlineResponse.from_outline(course) for course in page.items],
        pagination=PaginationResponse(limit=limit, offset=offset, total=page.total),
    )


@public_router.get("/courses/{course_id}")
async def get_course(course_id: UUID, service: Service) -> CourseResponse:
    try:
        course = await service.get_course(course_id)
    except ContentNotAvailableError:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND) from None
    return CourseResponse.from_overview(course)


@public_router.get("/courses/{course_id}/sections")
async def list_course_sections(
    course_id: UUID, service: Service
) -> SectionListResponse:
    try:
        sections = await service.list_sections(course_id)
    except ContentNotAvailableError:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND) from None
    return SectionListResponse(
        items=[SectionResponse.from_outline(section) for section in sections]
    )


@public_router.get("/sections/{section_id}/lessons")
async def list_section_lessons(
    section_id: UUID, service: Service
) -> LessonListResponse:
    try:
        lessons = await service.list_section_lessons(section_id)
    except ContentNotAvailableError:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND) from None
    return LessonListResponse(
        items=[LessonSummaryResponse.from_lesson(lesson) for lesson in lessons]
    )


def build_router(
    current_user_id: CurrentUserIdDependency, has_premium: HasPremiumDependency
) -> APIRouter:
    """Build the Learning routes around the caller's authentication.

    As in User Profiles, the composition root passes in ``current_user_id``, a
    dependency that authenticates the request and returns the caller's id. The
    progress routes take the user from it alone, never from the request.
    ``has_premium`` says whether the lessons of Premium are open to the caller,
    who can also be a visitor.
    """
    router = APIRouter(tags=["learning"])
    router.include_router(public_router)
    type HasPremium = Annotated[bool, Depends(has_premium)]

    @router.get("/lessons/{lesson_id}")
    async def get_lesson(
        lesson_id: UUID,
        # Before the service, whose snapshot has to be the last use of the session.
        has_premium: HasPremium,
        service: Service,
    ) -> LessonResponse:
        try:
            lesson = await service.get_lesson(lesson_id, has_premium=has_premium)
        except ContentNotAvailableError:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND) from None
        except PremiumNeededError:
            raise _premium_needed() from None
        return LessonResponse.from_lesson(lesson)

    @router.get("/lessons/{lesson_id}/video")
    async def get_lesson_video(
        lesson_id: UUID, has_premium: HasPremium, service: Service
    ) -> LessonVideoResponse:
        try:
            video = await service.get_lesson_video(lesson_id, has_premium=has_premium)
        except ContentNotAvailableError:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND) from None
        except PremiumNeededError:
            raise _premium_needed() from None
        return LessonVideoResponse.from_video(video)

    @router.get("/learning/streak")
    async def get_learning_streak(
        time_zone: Annotated[
            TimeZoneName,
            Query(
                description=(
                    "IANA name of the user's time zone, such as Europe/London. "
                    "It decides when a day begins."
                )
            ),
        ],
        user_id: Annotated[UserId, Depends(current_user_id)],
        service: ProgressService,
    ) -> LearningStreakResponse:
        streak = await service.get_streak(user_id, ZoneInfo(time_zone))
        return LearningStreakResponse.from_streak(streak)

    @router.get("/learning/progress")
    async def list_course_progress(
        user_id: Annotated[UserId, Depends(current_user_id)],
        service: ProgressService,
    ) -> CourseProgressListResponse:
        courses = await service.list_course_progress(user_id)
        return CourseProgressListResponse(
            items=[CourseProgressResponse.from_progress(course) for course in courses]
        )

    @router.get("/courses/{course_id}/progress")
    async def get_course_progress(
        course_id: UUID,
        user_id: Annotated[UserId, Depends(current_user_id)],
        service: ProgressService,
    ) -> CourseProgressResponse:
        try:
            progress = await service.get_course_progress(user_id, course_id)
        except ContentNotAvailableError:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND) from None
        return CourseProgressResponse.from_progress(progress)

    @router.get("/lessons/{lesson_id}/progress")
    async def get_lesson_progress(
        lesson_id: UUID,
        user_id: Annotated[UserId, Depends(current_user_id)],
        service: ProgressService,
    ) -> LessonProgressResponse:
        try:
            progress = await service.get_lesson_progress(user_id, lesson_id)
        except ContentNotAvailableError:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND) from None
        return LessonProgressResponse.from_progress(progress)

    @router.put(
        "/lessons/{lesson_id}/progress",
        description=(
            "Records that the user opened the lesson. Repeating it changes "
            "nothing, and a completed lesson stays completed. A locked lesson "
            "is refused with 409."
        ),
    )
    async def start_lesson(
        lesson_id: UUID,
        user_id: Annotated[UserId, Depends(current_user_id)],
        has_premium: HasPremium,
        service: ProgressService,
    ) -> LessonProgressResponse:
        try:
            progress = await service.start_lesson(
                user_id, lesson_id, has_premium=has_premium
            )
        except ContentNotAvailableError:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND) from None
        except PremiumNeededError:
            raise _premium_needed() from None
        except LessonLockedError:
            raise HTTPException(status_code=status.HTTP_409_CONFLICT) from None
        return LessonProgressResponse.from_progress(progress)

    @router.post(
        "/lessons/{lesson_id}/complete",
        description=(
            "Completes the lesson. Repeating it changes nothing. A locked lesson "
            "is refused with 409."
        ),
    )
    async def complete_lesson(
        lesson_id: UUID,
        user_id: Annotated[UserId, Depends(current_user_id)],
        has_premium: HasPremium,
        service: ProgressService,
    ) -> LessonProgressResponse:
        try:
            progress = await service.complete_lesson(
                user_id, lesson_id, has_premium=has_premium
            )
        except ContentNotAvailableError:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND) from None
        except PremiumNeededError:
            raise _premium_needed() from None
        except LessonLockedError:
            raise HTTPException(status_code=status.HTTP_409_CONFLICT) from None
        return LessonProgressResponse.from_progress(progress)

    return router


def _premium_needed() -> HTTPException:
    return HTTPException(
        status_code=status.HTTP_403_FORBIDDEN, detail="This belongs to Premium."
    )
