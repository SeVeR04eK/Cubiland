# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

Cubiland is a speedcubing platform (3×3×3, CFOP). This directory is the FastAPI backend; the git root is the parent directory, which also holds `docker-compose.yml`, `.env`/`.env.example`, `frontend/`, and `docs/` (architecture docs and ADRs live in `../docs/04-architecture/`, setup in `../docs/getting-started/`).

## Commands

Run from `backend/` (Python 3.14, Poetry 2.x). These mirror CI (`../.github/workflows/backend-ci.yml`):

```bash
poetry install --with dev --no-root
poetry run ruff check src tests alembic scripts
poetry run ruff format --check src tests alembic scripts
poetry run mypy src alembic scripts
poetry run pytest
poetry run pytest tests/unit/identity/test_auth_service.py::test_name   # single test
poetry run alembic -c alembic.ini upgrade head
poetry run uvicorn src.main:app --reload
```

Infrastructure (from repo root): `docker compose up -d db redis rabbitmq`. Postgres is exposed on host port **5433**, Redis on 6379.

`.env` (repo root, loaded via `src/core/paths.py`) uses Compose service hostnames (`db`, `redis`), which don't resolve from the host. For host-run tests/app, override in the shell:

```powershell
$env:TEST_DATABASE_URL = "postgresql+asyncpg://cubiland:<pw>@127.0.0.1:5433/cubiland_test"
$env:REDIS_URL = "redis://127.0.0.1:6379/0"
$env:TEST_RABBITMQ_URL = "amqp://cubiland:<pw>@127.0.0.1:5672//"
```

Without `TEST_RABBITMQ_URL` the integration tests of the readiness check are skipped.

The test database must be created once with `poetry run python scripts/provision_database.py`. `TEST_DATABASE_URL` is validated (`src/core/database_url.py`) to be a local DB named `cubiland_test` distinct from `DATABASE_URL`; integration tests drop and recreate all tables in it under a Postgres advisory lock. Redis integration tests skip if Redis is unreachable.

Other scripts: `scripts/retry_email_outbox.py` (manually retry due outbox emails), `scripts/import_courses.py` (load `content/courses/` into the database; `--check` only validates, `--reset COURSE_ID` takes a course back from the admin panel), `scripts/set_admin.py` (give or take the admin role).

## Architecture

**Modular monolith + Clean Architecture.** Each module in `src/modules/<name>/` has `domain/` (entities, value objects, repository Protocols, domain exceptions — no FastAPI/SQLAlchemy/Pydantic imports, enforced by `test_module_boundaries.py`), `application/` (use cases/services, Protocol contracts, unit-of-work Protocol), `infrastructure/` (SQLAlchemy models, repository implementations, external integrations), and `presentation/` (router, Pydantic schemas, FastAPI dependencies). `identity`, `user_profiles`, `learning` (published courses and users' progress in them), `content_management` (course import and the admin panel's changes) `solving` (solves and solve sessions) and `statistics` (personal best, averages and trends) are implemented.

Key patterns in the identity module (the template for new modules):

- **Ports as Protocols**: `application/contracts.py` and `application/unit_of_work.py` define `typing.Protocol` interfaces (password hasher, token services, clock, email provider, throttle, UoW). The services depend only on these: `RegistrationService` (sign-up, email verification), `PasswordResetService`, `AuthService` (login, token rotation, logout), `AccountService` (changes by the signed-in user) and `SessionService` (list of devices).
- **Composition in presentation**: `presentation/dependencies.py` has one function per service, such as `get_auth_service`, which wires concrete infrastructure into it per request. API tests swap the service via `api_app.dependency_overrides[get_auth_service]` with a stub.
- **Unit of work**: `SqlAlchemyIdentityUnitOfWork` wraps one `AsyncSession` and exposes repositories plus `profiles` (the `AccountProfiles` port, injected and bound to the same session); transactions are opened via `uow.transaction()`, which calls `session.begin()` in every module and so fails while another transaction is open on the request's shared session. `get_current_user` therefore rolls its reads back before it returns; any other dependency that reads through that session has to do the same. Sessions from `get_session` never commit implicitly.
- **Module boundaries**: `identity` never imports `user_profiles` (enforced by `tests/unit/composition/test_module_boundaries.py`). Identity owns the `AccountProfiles` port (`identity/application/account_profiles.py`, usernames as plain normalized strings, errors `InvalidAccountProfileError`/`UsernameUnavailableError`); `user_profiles/application/account_profiles.py` implements it, and `user_profiles` may import from Identity only that port and the port's application errors from `identity/application/exceptions.py`. `UserId` lives in the shared kernel (`src/shared/domain`), which every module may import. The two are wired only in the composition root `src/composition/identity.py::build_identity_unit_of_work`, used by `presentation/dependencies.py`, the Celery email tasks and `scripts/retry_email_outbox.py`; production code must not construct `SqlAlchemyIdentityUnitOfWork` or the profiles adapter anywhere else (tests may, to inject fakes; `test_module_boundaries.py` enforces this). `presentation/dependencies.py` importing `src.composition` is an intentional bootstrap dependency, not a boundary violation. `src/composition/` is application assembly (it imports modules); `src/shared/` is reserved for reusable code that modules import, so it must never import modules or hold wiring (`test_module_boundaries.py` enforces this); only stable, framework-free types used by several modules go in `src/shared/domain`. Login by username resolves the account id via the port, then locks the user row with `get_by_id_for_update`. The username unique constraint is mapped by `SqlAlchemyUserProfileRepository.add`/`update` (both flush), not by Identity's UoW, which maps only its own constraints.
- **User Profiles API** (`GET`/`PATCH /users/me`): `user_profiles/presentation/router.py::build_router` takes the auth dependency as an argument because the module can't import Identity's `get_current_user`; `src/composition/media.py::build_user_profiles_router` supplies it and `main.py` mounts the result. API tests override `get_current_user` and `get_user_profile_service`. `UserProfileService` lives in `user_profiles/application/` with its own `UserProfilesUnitOfWork`. Updates lock the profile row (`get_by_user_id_for_update`) so concurrent partial PATCHes serialize.
- **Pictures** (`media`, ADR-0014): `MediaService.store` lets Pillow draw an uploaded picture anew and puts it into the bucket; `GET /media/{id}` is public. An asset has no owner. The Beat task `media.delete_unused` deletes what nothing has referred to for a day, by the queries in `REFERENCES` (`src/composition/media.py`), so a new reference needs a query there. User Profiles reaches Media only through its port `PictureStore`. Without the `S3_*` settings nobody can upload (`is_avatar_editable`); tests use `tests/unit/media/fakes.py`.
- **User settings** (`GET`/`PATCH /users/me/settings`, `user_profiles`): `SettingsData` (`domain/entities/user_settings.py`) holds every setting with its default. A user without a row gets the defaults, and the first change creates the row through `get_or_add_for_update`, like lesson progress. `settings_data` is JSONB read with a Pydantic `TypeAdapter` in `infrastructure/`, so a new setting needs a default but no migration. Add it to `SettingsChanges` and both schemas too (`test_every_layer_has_the_same_settings` checks this), and to the table in `API_DESIGN.md`. The defaults must match how the timer works for visitors.
- **Course content** (ADR-0013, author guide in `content/README.md`): YAML files in `content/courses/` are the source of a course until an administrator changes it (`source` = `PANEL`); then the import skips it. `CourseImportService` (`content_management`) matches rows by the UUIDs in the files, writes only changes and archives what is missing, never deletes. `CourseEditor` serves the admin routes; it deletes only what was never published. `learning` owns the tables, the entities and the lesson blocks (`learning/domain/lesson_content.py`, plain dataclasses that check their own rules; Pydantic builds them from YAML and JSONB in `infrastructure/`, and `presentation/schemas.py` describes them for the API). `content_management` may import only `src.modules.learning.domain`; `src/composition/content_management.py` wires the repository. Learner-facing reads go from `CourseService` through `PublishedCourseRepository`, whose lesson queries all use `_visible_lessons` (lesson *and* course published).
- **Learning progress** (`learning`): a lesson without a row is `NOT_STARTED`, progress only moves forward, and a repeated completion keeps the first `completed_at`. Lessons are completed one by one: `CourseProgress` (`domain/entities/course_progress.py`) derives the locked ones from the course order and the user's rows, and `LearningProgressService` refuses to start or complete those (409). `get_or_add_for_update` inserts with `ON CONFLICT DO NOTHING` and then locks the row, so requests sent twice at once are safe. `LearningStreak` (`GET /learning/streak`) is derived from the same rows, in the time zone the client sends. The course routes stay public in `public_router`; `build_router` adds the progress routes, wired in `src/composition/learning.py`.
- **Solves** (`solving`): `duration_ms` is the measured time and is never changed; the penalty is stored beside it. `POST /solves` is idempotent per client-chosen `id` (201 when stored, 200 with the stored solve when repeated). Every solve belongs to a session of the same user (composite foreign key), and deleting a session deletes its solves. A user always has a session: `first_session` creates it under an advisory lock when sessions are listed or a solve is saved without one. Its router is built like User Profiles', in `src/composition/solving.py`.
- **Statistics** (`statistics`): nothing is stored; every request calculates from the solves. The formulas are in `domain/averages.py` and documented in `docs/02-requirements/BUSINESS_RULES.md` section 6.1; change both together. The module may import only `src.modules.solving.domain` and reads through its `SolveResultRepository`, whose times include the penalty (`None` is a DNF) and whose order is that of the solve history. The solves of a best average come from its `SolveRepository`. `src/composition/statistics.py` supplies the implementations. `MetricCalculator` takes the solves session by session and newest first, in parts, so the event loop is not blocked for long.
- **Error mapping**: domain/application exceptions are caught in `presentation/router.py` and turned into `HTTPException`s; `src/core/exceptions.py` renders every error as `{"error": {"code", "message", "details"}}`. Login failures intentionally return identical responses regardless of account state.
- **Transactional email outbox**: registration, resend-verification and password-reset write the user/token rows and an encrypted outbox record in one transaction. After commit, registration and resend call `EmailOutboxDispatcher.deliver` directly (delivery failure → 503 on register, still 204 on resend; if a worker already holds the message's lease, `deliver` returns `False` without waiting, so the response can precede the worker's delivery outcome); `password/forgot` does not, so its email is sent only by the Celery worker after the next Beat scan (shows in `celery_worker` logs, not `api`). Celery (`src/infrastructure/celery_app/`, RabbitMQ broker) handles retries, and Beat runs `identity.email_outbox.scan_pending` every 30s. The DB lease/attempt counters are the source of truth — Celery has no retry policy of its own. Delivery is at-least-once.
- Tokens (refresh, email verification, password reset) are stored only as hashes. Refresh token goes in an HttpOnly cookie scoped to `/api/v1/auth`; cookie-authenticated endpoints require Origin + double-submit CSRF (`validate_cookie_request`).

**App entry** (`src/main.py`): `app` is `CORSMiddleware` wrapping `api_app` (the actual `FastAPI` instance — use `api_app` in tests). Routers mount under `/api/v1`. A global slowapi default rate limit applies; per-route limits come from settings. `/health/live` is process-only; `/health/ready` checks PostgreSQL, Redis and RabbitMQ (`src/composition/health.py`, `src/infrastructure/health.py`). Both are exempt from the rate limit, because its storage is Redis in production.

**Config** (`src/core/config.py`): a single `Settings` instance with heavy validation; `environment="production"` enforces secrets, HTTPS URLs, Redis, etc., and `EMAIL_PROVIDER=console` is rejected outside development. Importing `src.core.config` requires `DATABASE_URL` to be set.

**Database/migrations**: one async engine in `src/infrastructure/database/engine.py`. New ORM models must be imported in `src/infrastructure/database/model_registry.py` for Alembic to see them. Migration files are named `YYYYMMDD_NN_slug.py` with matching revision IDs (e.g. `20261207_02`), chained linearly via `down_revision`.

## Conventions

- Python 3.14 syntax is used, including unparenthesized multi-exception `except A, B:` (PEP 758) — this is valid, not a bug.
- Ruff: line length 88, rules `E4,E7,E9,F,I`. mypy checks `src` with `check_untyped_defs`.
- **Comments are required where the code alone doesn't explain itself.** When writing or changing code, add or update comments in the same change. Comment the *why*, not the *what*:
  - concurrency and locking: lock order, `FOR UPDATE`/`skip_locked`, conditional UPDATEs used as race guards, steps that only make sense under concurrency;
  - security choices: anti-enumeration (identical responses, swallowed errors), timing floors, fail-closed behaviour, what a secret or hash protects against;
  - transaction boundaries: why work runs before/after commit, why an error is deferred so a write isn't rolled back, explicit `flush()`/`commit()` calls;
  - coupling to constants, constraints or library internals elsewhere (e.g. lease vs. Celery time limit, CHECK constraints the code must satisfy, private slowapi APIs);
  - workarounds and anything a reviewer would likely "simplify" into a bug.
  Use a docstring for a class/function whose contract or lifecycle isn't obvious from its name and signature. Don't comment self-explanatory code, restate the line below, or reference tickets/PRs/history (that belongs in commit messages). Keep comments accurate: when behaviour changes, fix or remove the comment it invalidates. Comment lines also respect the 88-char limit.
- Branch from `develop` (`feature/`, `fix/`, `docs/`, `refactor/`); PRs target `develop` and are squash-merged by default, or merged with a merge commit when every commit in the PR is a clean, self-contained conventional commit worth keeping. Conventional commit messages, scoped by module (e.g. `feat(identity): ...`).
