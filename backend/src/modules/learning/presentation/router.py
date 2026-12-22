from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, status

from src.modules.learning.application.course_service import CourseService
from src.modules.learning.application.exceptions import ContentNotAvailableError
from src.modules.learning.presentation.dependencies import get_course_service
from src.modules.learning.presentation.schemas import (
    CourseListResponse,
    CourseResponse,
    LessonListResponse,
    LessonResponse,
    LessonSummaryResponse,
    PaginationResponse,
    SectionListResponse,
    SectionResponse,
)

# These routes are public: signed-out visitors can read published courses.
router = APIRouter(tags=["learning"])

type Service = Annotated[CourseService, Depends(get_course_service)]


@router.get("/courses")
async def list_courses(
    service: Service,
    limit: Annotated[int, Query(ge=1, le=100)] = 20,
    # The upper bound is PostgreSQL's bigint, which OFFSET is sent as.
    offset: Annotated[int, Query(ge=0, le=2**63 - 1)] = 0,
) -> CourseListResponse:
    page = await service.list_courses(limit=limit, offset=offset)
    return CourseListResponse(
        items=[CourseResponse.model_validate(course) for course in page.items],
        pagination=PaginationResponse(limit=limit, offset=offset, total=page.total),
    )


@router.get("/courses/{course_id}")
async def get_course(course_id: UUID, service: Service) -> CourseResponse:
    try:
        course = await service.get_course(course_id)
    except ContentNotAvailableError:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND) from None
    return CourseResponse.model_validate(course)


@router.get("/courses/{course_id}/sections")
async def list_course_sections(
    course_id: UUID, service: Service
) -> SectionListResponse:
    try:
        sections = await service.list_sections(course_id)
    except ContentNotAvailableError:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND) from None
    return SectionListResponse(
        items=[SectionResponse.model_validate(section) for section in sections]
    )


@router.get("/sections/{section_id}/lessons")
async def list_section_lessons(
    section_id: UUID, service: Service
) -> LessonListResponse:
    try:
        lessons = await service.list_section_lessons(section_id)
    except ContentNotAvailableError:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND) from None
    return LessonListResponse(
        items=[LessonSummaryResponse.model_validate(lesson) for lesson in lessons]
    )


@router.get("/lessons/{lesson_id}")
async def get_lesson(lesson_id: UUID, service: Service) -> LessonResponse:
    try:
        lesson = await service.get_lesson(lesson_id)
    except ContentNotAvailableError:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND) from None
    return LessonResponse.model_validate(lesson)
