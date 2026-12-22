"""Shared project directory paths."""

from pathlib import Path

BACKEND_ROOT = Path(__file__).resolve().parents[2]
REPOSITORY_ROOT = BACKEND_ROOT.parent
PROJECT_ROOT = (
    REPOSITORY_ROOT if (REPOSITORY_ROOT / ".env.example").is_file() else BACKEND_ROOT
)
COURSE_CONTENT_ROOT = BACKEND_ROOT / "content" / "courses"
