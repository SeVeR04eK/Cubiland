from src.core.paths import COURSE_CONTENT_ROOT
from src.modules.content_management.infrastructure.yaml_courses import load_courses
from src.modules.progression.application.activity_reader import BEGINNER_COURSE_ID


def test_the_beginner_course_is_among_the_shipped_ones() -> None:
    courses = load_courses(COURSE_CONTENT_ROOT)

    assert BEGINNER_COURSE_ID in {course.id for course in courses}
