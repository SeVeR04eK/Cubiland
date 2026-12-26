# ADR-0013: Course Content from Repository Files

- **Status:** Accepted
- **Date:** 2026-12-22
- **Scope:** MVP

## Context

The admin panel and its API are not part of the MVP, but the beginner course still has to be added to PostgreSQL and published. The media upload endpoints also follow after the MVP, so lesson images need another source.

## Decision

Keep the course content as **YAML or JSON files in the repository** and load it with a **backend import command**. The command validates the files and creates or updates courses, sections and lessons by stable identifiers, so it can be run repeatedly.

Commit lesson images to the repository together with the content and serve them as **static files through Nginx** with the frontend.

## Alternatives Considered

- **Alembic data migrations:** not selected because every text correction would need a new migration and content would be mixed with schema history.
- **Admin API without a panel:** not selected because it needs the most backend work before the MVP and keeps content outside version control.
- **Static content in the frontend:** not selected because the backend serves courses and lessons, and the content would have to move to the database later.
- **Lesson images in object storage from the start:** not selected because a storage provider would have to be chosen and set up before the MVP.

## Consequences

**Benefits**
- Content changes are reviewed in pull requests and kept in version history.
- Every environment can be filled with the same content.
- Lesson images do not depend on an object storage provider in the MVP.

**Trade-offs**
- Each content correction needs a commit and an import run.
- Lesson images must move to object storage when the admin panel is added.
- Once content can be edited in the admin panel, a single source must be chosen so that an import does not overwrite those edits.

## Implementation Notes

The command belongs to the Content Management module and applies the same content schema and publication rules as the later admin operations. The publication status is set in the files. In the MVP, image blocks refer to static file paths instead of `MediaAsset` identifiers.

The following points were left open and decided during implementation (2026-12-22):

- **Format:** YAML, because lesson text stays readable and easy to review. The files are read with a safe loader and checked against a strict schema.
- **Location:** `backend/content/courses/<course>/`, with `course.yaml` for the course and its sections and one file per lesson. Images are kept in `frontend/public/lessons/<course>/`. Each Docker image is built from its own folder, so both ship without a changed build context.
- **Identifiers:** every course, section and lesson has a fixed UUID v4 in the files, which is its primary key in every environment.
- **Removed content:** courses and lessons missing from the files are archived, never deleted, so users' progress is kept. Adding them back with the same id restores them. A removed section stays stored and is hidden because it has no published lessons.

The command is `backend/scripts/import_courses.py` and is run explicitly, after the migrations. The author guide is `backend/content/README.md`.

## Addition of 2026-12-26: the Admin Panel

The admin panel can change every course and write new ones. The question of the single source is answered for each course on its own:

- A course follows the files until it is changed in the panel. The column `source` then turns from `FILES` to `PANEL`, and the import leaves the whole course alone and says so. Archiving a course in the panel is such a change too.
- `scripts/import_courses.py --reset COURSE_ID` gives a course back to the files. What was changed in the panel is lost then.
- A course that was written in the panel is not in the files and is not archived by the import.

One source for each course was preferred to merging both, because a text that comes partly from a pull request and partly from the panel could not be checked anywhere. Writing the changes back to the files was not selected, because the server has no access to the repository.

Pictures are still files in `frontend/public/lessons/`; a lesson in the panel can name them, but not add new ones.

ADR-0010 remains the direction for media storage. This record only defers it for lesson images.

## Related Documents

- `ADR-0010-s3-compatible-media-storage.md`
- `../SYSTEM_ARCHITECTURE.md`
- `../BACKEND_ARCHITECTURE.md`
- `../DOMAIN_AND_DATABASE.md`
