# Course content

The courses are YAML files in this folder. `scripts/import_courses.py` validates them and loads them into PostgreSQL (see [ADR-0013](../../docs/04-architecture/decisions/ADR-0013-course-content-import.md)).

```text
content/courses/
├── beginner-3x3x3/
│   ├── course.yaml          the course, its sections and the order of their lessons
│   ├── notation.yaml        one file per lesson
│   └── ...
├── advanced-f2l/
├── cfop/
├── finger-tricks/
└── full-cfop/
```

Lesson images belong in `frontend/public/lessons/<course folder>/`, because the frontend serves them. Pictures that were uploaded in the admin panel have paths such as `/media/<id>` and exist only on the server where they were uploaded, so do not use them here.

## Commands

From `backend/`:

```bash
poetry run python scripts/import_courses.py --check   # validate only, does not connect to the database
poetry run python scripts/import_courses.py           # validate and import
```

With Docker Compose, from the repository root: `docker compose exec api python scripts/import_courses.py`. Apply the migrations first. The import does not run on its own: run it after every deployment that changes the content.

## Files and the admin panel

An administrator can change a course at `/admin`. From then on the import leaves this course alone and says so, so changes of its files have no effect. To take the course from the files again, and lose what was changed in the panel:

```bash
poetry run python scripts/import_courses.py --reset <id of the course>
```

## Rules

- **Never change or reuse an `id`.** It is the database key that learners' progress refers to. Titles, file names, order and section can change freely. Create an id for a new entry with `python -c "import uuid; print(uuid.uuid4())"`.
- `status` is `DRAFT`, `PUBLISHED` or `ARCHIVED`. A lesson can only be published in a published course.
- `needs_premium: true` in `course.yaml` puts the whole course into Premium. Everyone still sees its lessons in the list, but they open only with Premium. It has no effect while Premium is switched off.
- A lesson file must be listed in `course.yaml`. The order there is the order learners see.
- **Removing a lesson or course from the files archives it.** Learners no longer see it, but the row and their progress stay. Adding it back with the same id restores it. The import never deletes, and it refuses to run without any course.

## Lesson content

`content` has a `version` (always `1`), an `objective` (one sentence) and a list of `blocks`. Texts are plain text without Markdown.

| Block | Fields | Use |
|---|---|---|
| `heading` | `text` | Title of a part of the lesson |
| `paragraph` | `text` | Explanation |
| `list` | `style` (`ordered` or `unordered`), `items` | Steps or cases |
| `moves` | `notation`, `description` | A move or algorithm, for example `R U R' U'`. Wide moves are `r` or `Rw` |
| `image` | `src` (`/lessons/<course>/<file>`), `alt`, optional `caption` | SVG, PNG, WebP or JPG image |
| `practice` | `text`, optional `needs_scramble` | Exercise on the learner's own cube. It links to a scramble in the timer, unless `needs_scramble` is `false` |

The schema is defined in `src/modules/learning/domain/lesson_content.py`. Try algorithms on a cube before publishing them: the import checks their notation, not what they do.

The frontend shows the moves on a cube. Which one they begin with or lead to, and what the lesson page says at the end, is in `frontend/src/features/learning/lib/lessonGuides.ts` and the files that it names, by the id of the lesson. The moves of a lesson without an entry there begin with a solved cube.

A new course also needs an entry in `frontend/src/app/publicPages.ts`, because visitors can open its page.
