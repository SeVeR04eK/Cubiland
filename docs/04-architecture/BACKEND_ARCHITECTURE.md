# Backend Architecture

**Project:** Cubiland  
**Document:** Backend Architecture  
**Status:** Approved architectural direction  
**Scope:** MVP

## 1. Overview

The Cubiland backend is built with Python and FastAPI using a Modular Monolith architecture combined with Clean Architecture principles.

The backend is deployed as a single application but internally separated into independent business modules.

The architecture aims to provide:

- Clear separation of responsibilities.
- Maintainable and testable business logic.
- Explicit module boundaries.
- Independent development of business capabilities.
- Extensibility for future functionality.

Identity, User Profiles, Learning, Content Management, Solving, Statistics,
Practice and Algorithms are the currently implemented modules. User Profiles implements Identity's `AccountProfiles` port, which
Identity uses to create the profile during registration and to resolve
usernames at login, and it exposes the authenticated user's own profile through
`GET` and `PATCH /users/me` and the user's settings through
`GET` and `PATCH /users/me/settings`. Learning serves the published courses, sections and
lessons and records each user's progress in them, and Content Management imports
them from repository files and lets administrators change them. Solving stores solves in the user's solve sessions,
and Statistics calculates the personal best, averages and trends from them. Practice
stores the results of finished drills, and Algorithms the times of attempts at an
algorithm.

## 2. Technology Stack

| Technology | Purpose |
|---|---|
| Python | Main programming language |
| FastAPI | Backend framework and REST API |
| Uvicorn | ASGI server |
| SQLAlchemy 2.0 AsyncIO | Asynchronous database access |
| PostgreSQL | Primary relational database |
| Alembic | Database migrations |
| Redis | Caching and rate limiting |
| RabbitMQ | Message broker for background tasks |
| Celery | Background task processing |
| Celery Beat | Scheduled periodic tasks |
| Resend | Transactional email delivery |
| Pydantic | Data validation and serialization |
| JWT | Authentication |
| Docker | Containerization |
| Docker Compose | Local and production service orchestration |

## 3. Architectural Style

### 3.1 Modular Monolith

The application follows a Modular Monolith architecture.

All backend modules are part of one deployable application and run within the same backend service.

Each module is responsible for a specific business area and should encapsulate its own:

- Business logic.
- Application use cases.
- Data access requirements.
- API endpoints.
- Validation rules.

Modules should avoid direct dependencies on the internal implementation of other modules.

Communication between modules should happen through clearly defined interfaces and application-level operations.

### 3.2 Clean Architecture

The backend follows Clean Architecture principles.

The application is divided into four main layers:

1. Presentation
2. Application
3. Domain
4. Infrastructure

Dependencies point inward, toward the Domain Layer.

The Domain Layer must not depend on FastAPI, SQLAlchemy, Redis or other infrastructure technologies.

## 4. Application Layers

### 4.1 Presentation Layer

**Responsibility:** Handle incoming HTTP requests and outgoing responses.

Contains:

- FastAPI routers.
- API endpoints.
- Request and response schemas.
- Dependency injection.
- Authentication and authorization integration.
- HTTP-specific exception handling.

The Presentation Layer should not contain business logic.

Its responsibility is to validate incoming data, invoke application use cases and return appropriate HTTP responses.

### 4.2 Application Layer

**Responsibility:** Coordinate application operations and implement use cases.

Contains:

- Use cases.
- Application services.
- DTOs where required.
- Repository interfaces.
- Application-level validation.
- Transaction orchestration.

Examples:

- RegisterUser
- AuthenticateUser
- CreateCourse
- UpdateLesson
- RecordSolve
- GetUserStatistics

The Application Layer coordinates domain behavior and infrastructure abstractions without depending directly on framework-specific implementations.

### 4.3 Domain Layer

**Responsibility:** Represent core business concepts and enforce business rules.

Contains:

- Domain entities.
- Value objects.
- Domain services.
- Business rules.
- Domain exceptions.
- Repository interfaces.

The Domain Layer is independent of external frameworks and infrastructure.

Business rules should be implemented here whenever they belong to the domain rather than HTTP handling or persistence.

### 4.4 Infrastructure Layer

**Responsibility:** Provide implementations for external technical dependencies.

Contains:

- SQLAlchemy models.
- Repository implementations.
- Database configuration.
- Database session management.
- Redis integration.
- RabbitMQ integration.
- Celery application initialization and configuration.
- Celery task definitions.
- Email service implementation (Resend provider).
- Email templates.
- Object Storage integration.
- External service integrations.
- Security-related infrastructure implementations.

Infrastructure implementations satisfy interfaces defined by the inner application layers.

Background task infrastructure is organized separately to maintain clean boundaries:
- Celery application setup belongs in the infrastructure layer.
- Task definitions are organized by domain module.
- Email service abstraction allows provider replacement.

## 5. Backend Business Modules

The following describes the module responsibilities. All of them are
implemented, except for the media of Content Management.

The code is divided into these folders:

| Folder in `backend/` | Contents |
|---|---|
| `src/main.py` | The application: middleware and the routers of all modules. |
| `src/modules/<module>/` | One module, with a folder for each layer that it has. |
| `src/composition/` | One file per module that connects it with other modules. |
| `src/infrastructure/` | The database engine and migrations' model registry, Redis, Celery with its tasks, error tracking. |
| `src/shared/` | Small types without a framework that several modules use, such as `UserId` and the clock. |
| `src/core/` | Settings, logging, rate limits and the format of errors. |
| `tests/unit/`, `tests/integration/` | One folder per module, and one for each folder above. Tests that need PostgreSQL get a database from `tests/integration/conftest.py`. |
| `tests/api/`, `tests/security/` | The HTTP routes with stand-ins for the services, and rules that concern the whole application. |

### 5.1 Identity & Access

Responsible for user identity and access management.

Main responsibilities:

- User registration.
- User authentication.
- Access Token generation.
- Refresh Token handling.
- Password registration, authentication, reset and change.
- Signing in with Google, whose answers `GoogleOpenIdConnect` checks ([ADR-0018](decisions/ADR-0018-google-sign-in-on-the-server.md)).
- Role-based authorization.
- Account-related operations.
- Email verification token generation, validation, and resend.
- Creating encrypted Outbox messages transactionally with account changes.
- Awaiting the request-side Outbox dispatcher's delivery attempt after commit
  for registration and resend (if a worker has already claimed the message,
  the dispatcher returns without waiting for the worker's attempt); Celery
  handles due retries and pending-message recovery by stable Outbox ID.
- Password reset token generation, validation, and single-use consumption;
  reset emails are delivered only by the Celery Outbox scan.
- The texts of these emails, with a class for each language in
  `application/account_emails/`. The request names the language
  ([ADR-0020](decisions/ADR-0020-translated-interface.md)).

### 5.2 User Profiles

Responsible for user profile information.

Main responsibilities:

- Retrieving user profiles.
- Updating profile information.
- Managing user-specific profile data.

### 5.3 Learning

Responsible for the learning experience.

Main responsibilities:

- Retrieving available courses.
- Retrieving course sections.
- Retrieving lessons.
- Managing learning progress.
- Recording completed lessons.
- Providing course content to users.
- Writing the script of a lesson's video from its content (`domain/lesson_video.py`).

### 5.4 Content Management

Responsible for course content management. Content comes from the files of the repository, through the import command, and from the admin panel. `CourseImportService` and `CourseEditor` share the unit of work and the rules of publication in `application/publication.py`. The import leaves every course alone whose `source` is `PANEL`.

Main responsibilities:

- Importing and validating course content files.
- Creating and editing courses.
- Managing course sections.
- Creating and editing lessons.
- Managing lesson ordering.
- Managing publication status.

Administrative operations must require appropriate permissions. The router takes the id of the administrator from a dependency that `src/composition/content_management.py` fills, because the module knows nothing about Identity.

### 5.5 Solving

Responsible for solve records and solving history.

Main responsibilities:

- Recording completed solves.
- Retrieving solve history.
- Managing solve records.
- Managing the solve sessions that group them.
- Validating solve-related data.
- Supporting solve-related operations.

The timer itself runs on the frontend. The backend receives and persists completed solve records.

### 5.6 Statistics

Responsible for analyzing user solving performance.

Main responsibilities:

- Calculating performance metrics.
- Providing personal best results.
- Calculating averages.
- Providing statistics of all solves or of one session (selected periods are not implemented).
- Supporting statistics visualization in the frontend.

Statistics must be based on persisted solve records and follow consistent calculation rules.

### 5.7 Practice

Responsible for the results of practice drills.

Main responsibilities:

- Recording what came out of a finished drill.
- Providing the newest result of each drill.
- Checking that a result has the values its drill measures.

The drills themselves run on the frontend, like the timer. Practice uses no other module.

### 5.8 Algorithms

Responsible for the times a user takes to do the algorithms of the first two layers and the last one.

Main responsibilities:

- Recording attempts at a case.
- Providing the newest attempts at a case.
- Providing the best time and the number of attempts of every case.

The cases, their moves and their pictures are content of the frontend. The module knows only their ids. Algorithms uses no other module.

### 5.9 Progression

Responsible for the achievements, the level, the goals and the weekly challenges of a user.

Main responsibilities:

- Deciding which achievements a user has reached, from what Algorithms, Learning, Practice and Solving have stored.
- Keeping the day on which an achievement was reached first.
- Calculating the level.
- Keeping the goals that a user sets.
- Choosing the challenges of a week, and deciding which ones a user has completed.

### 5.10 Shop

Responsible for coins and for the looks that a user can buy with them.

Main responsibilities:

- Giving coins for achievements, weekly challenges and completed lessons.
- Selling the looks of the cube and the timer.
- Keeping which look a user has chosen.

### 5.11 Data Export

Responsible for the file with everything that is kept about a user. The queries are in `src/composition/data_export.py`, because every module owns a part of the data. A test fails when a new table of a user is not among them.

### 5.12 Analytics

Responsible for counting visitors without recognising them. Visits are counted in Redis, and a Celery task stores the totals of each day in PostgreSQL. Analytics uses no other module.

### 5.13 Media

Stores the pictures that people upload: profile pictures and lesson images. `PillowImageProcessor` draws each one anew, so that nobody gets a file that was not checked, and `S3ObjectStorage` keeps them in a bucket. Without the `S3_*` settings the module takes no pictures, and everything else works.

The module knows nothing about who refers to a picture. `src/composition/media.py` gives it the queries that find the references, and User Profiles a `PictureStore`. A new module that refers to pictures needs a query in `REFERENCES` there, or its pictures are deleted after a day.

### 5.14 Community

Responsible for what users see of each other.

Main responsibilities:

- Showing public profiles with the best times and achievements.
- Ranking users on the leaderboards.
- Holding the weekly competition.
- Letting users become friends, by a request or by a link.
- Holding the rooms of the chat.
- Taking reports about profiles and messages.
- Letting administrators delete a message, and hide a profile and show it again.

Community reads what other modules have stored and uses only their domains; `src/composition/community.py` supplies the repositories. Whether a profile is visible to everyone is decided by `UserProfile.is_visible` alone. Everything that shows a user to others has to respect it. The only exception are friends: `find_person` also gives a private profile to those whom its owner has added.

The best average of a user can be anywhere in their history, so the standings are stored. The Celery task `community.renew_leaderboards` renews them every hour, and `LeaderboardService.get_own_place` those of the user who looks at a leaderboard. `StandingCalculator` finds them. The friends of a user are compared by the same standings, so private users with friends have some as well.

The scrambles of the competition have to be the same for everyone, but only the browser can make them. The server therefore draws a random state of the cube, and cubing.js in the browser finds the moves that lead there. It always finds the same ones for the same state. The states of a week are drawn at the first request in it, and `CompetitionService` gives a user each one only after the solve before it.

`ChatService` has the messages, which only users with a visible profile can write. The open page asks for new ones ([ADR-0015](decisions/ADR-0015-chat-by-polling.md)), and the Celery task `community.delete_old_messages` deletes them after 90 days. The chat is switched on with `CHAT_ENABLED`. `src/composition/features.py` tells the frontend about settings of this kind.

### 5.15 News

Holds the articles that administrators write about speedcubing. `NewsEditor` is for them, and `NewsService` for everyone. News uses no other module.

### 5.16 Premium

Knows who has a subscription. `PremiumService` leads users to the pages of Stripe and keeps a copy of their subscription ([ADR-0016](decisions/ADR-0016-payments-with-stripe-checkout.md)). `StripePayments` is the only class that talks to Stripe. Premium uses no other module, and does not know what belongs to it.

What belongs to Premium is decided where it is offered: `free_challenges_of` in Progression, `premium_user_id` in `src/composition/premium.py` for a whole route, and `needs_premium` of a course and the videos in Learning, which gets `has_premium` from there. All of them use only the stored copy, so Cubiland works as usual while Stripe does not. Identity ends the subscription of a deleted account through its port `Subscriptions`.

The module is switched on with `PREMIUM_ENABLED`. While it is off, everything is free.

### 5.17 Reminders

Knows when users want to be reminded of their next lesson. `ReminderService` is for the user's settings. `ReminderSender` is run by the Celery task `reminders.send_due` every five minutes and writes the emails that are due.

`next_at` of a reminder is moved on in the same transaction that puts the email into the Outbox, so each comes once, also if the task runs twice. Every reminder has a transaction of its own, so that one that fails does not hold up the others. It is tried again with the next run, until it is three hours late.

Reminders uses no other module. Its ports `Learners` and `ReminderEmails` are filled in `src/composition/reminders.py`: the next lesson comes from `NextLessonService` in Learning, the language from the settings in User Profiles, and Identity's Outbox delivers the email. Its texts have a class for each language in `application/reminder_email/`.

## 6. Module Boundaries and Dependencies

Modules should remain logically independent.

The following rules apply:

- A module owns its business logic.
- A module should not directly manipulate another module's database models.
- Cross-module operations should use defined interfaces or application-level services.
- Shared functionality should be introduced only when it represents genuinely common behavior.
- Circular dependencies between modules must be avoided.

The direction of a dependency is fixed per pair of modules. A module that needs
something from another defines the contract (a `typing.Protocol` port in its
`application` layer) and the other module implements it; the two are wired in
the composition root (`src/composition/`), not inside either module.

Identity and User Profiles follow this rule:

- Identity owns accounts and issues their `UserId`s; User Profiles owns
  profiles and `Username`. The `UserId` type itself lives in the shared kernel
  (`src/shared/domain`), because every module that stores user-owned data
  refers to the owning account by it.
- Identity defines the `AccountProfiles` port. Usernames cross it as plain
  normalized strings, and failures as Identity application errors, so Identity
  does not import anything from User Profiles.
- User Profiles implements the port and may import from Identity only that
  port with its errors.
- `src/composition/identity.py` binds the port's implementation to the identity
  unit of work's database session, so account and profile creation commit or
  roll back as one transaction.
- Each module interprets only its own database constraints: a username
  conflict is reported by the User Profiles repository (on both profile
  creation and update), never by the Identity unit of work.
- User Profiles' HTTP routes need the authenticated caller, but the module may
  not import Identity's presentation layer. Its router is therefore built with
  the authentication dependency as an argument, and
  `src/composition/user_profiles.py` supplies one derived from Identity's
  `get_current_user`. Routes take no user or profile id from the client, so a
  caller can reach only their own profile.
- Production entry points (FastAPI dependencies, Celery tasks, scripts) reuse
  `build_identity_unit_of_work`; only tests construct the unit of work
  directly, to inject fakes. Identity's `presentation/dependencies.py`
  imports the composition root as an intentional bootstrap dependency. Moving
  HTTP assembly fully into the application bootstrap is possible later, if
  dependency management grows more complex.

`src/composition/` and `src/shared/` have opposite roles. Composition is
application assembly: it imports concrete implementations from several modules
and connects them. Shared is reserved for reusable code that modules import; it
must not import modules or contain wiring. Its `domain` package is a small
shared kernel of framework-free types used by several modules, currently
`UserId`. A type belongs there only when it is stable and more than one module
needs it; authentication, wiring and ports stay out (ports belong to the module
that needs them).

Examples:

- Learning provides course and lesson information to the user-facing application.
- Content Management manages course content through its import command and its administrative operations. Learning owns the course tables: Content Management imports only Learning's domain package, and `src/composition/content_management.py` supplies the repository. Learning does not depend on Content Management.
- Solving owns solve records.
- Statistics uses solve data through an explicitly defined module interface: the `SolveResultRepository` and the `SolveRepository` in Solving's domain package, the only package of Solving it imports. Solving implements them and `src/composition/statistics.py` connects the two, as for Content Management and Learning. Solving applies the penalty and adds up; the formulas belong to Statistics. Solving does not depend on Statistics.

## 7. Database Access

The backend uses SQLAlchemy 2.0 with AsyncIO for asynchronous database access.

### 7.1 Database Interaction

- PostgreSQL is the primary database.
- SQLAlchemy provides ORM functionality.
- Alembic manages database schema migrations.
- Database operations use asynchronous SQLAlchemy APIs.
- Database sessions are managed through application dependencies and appropriate transaction boundaries.

### 7.2 Repository Pattern

The application uses the Repository Pattern to separate business operations from persistence details.

Repository interfaces are defined in the inner layers.

Their SQLAlchemy-based implementations belong to the Infrastructure Layer.

Use cases should depend on repository abstractions rather than directly accessing SQLAlchemy models.

### 7.3 Transactions

Database transactions should be managed at the application use-case boundary where appropriate.

Operations that must succeed or fail together should be executed within a single transaction.

## 8. API Layer

FastAPI provides the HTTP API.

API endpoints should:

- Validate request data.
- Enforce authentication and authorization.
- Invoke application use cases.
- Return structured responses.
- Use appropriate HTTP status codes.
- Avoid containing business logic.

The API uses JSON for request and response payloads.

The versioned API prefix is:

`/api/v1`

Detailed endpoint definitions, schemas and response conventions are specified in `API_DESIGN.md`.

## 9. Dependency Injection

FastAPI dependency injection is used to provide application dependencies.

Examples include:

- Database sessions.
- Repository implementations.
- Application use cases.
- Authentication context.
- Authorization dependencies.

Dependency configuration should remain organized and should not introduce unnecessary coupling between modules.

## 10. Authentication and Authorization

Authentication uses JWT Access Tokens and Refresh Tokens.

Authorization is based on user roles and permissions.

The MVP requires at least:

- User
- Admin

Administrative use cases must verify that the authenticated user has the required administrative permissions.

Detailed token lifecycle, refresh handling, password security and authorization policies are defined in `AUTHENTICATION_AND_SECURITY.md`.

## 11. Caching

Redis is included in the MVP for caching and rate limiting.

The backend may use caching for frequently accessed data when appropriate.

Caching rules should account for:

- Cache expiration.
- Cache invalidation.
- Data consistency.
- Cache failures.
- Avoiding stale course or user information.

Redis must not replace PostgreSQL as the source of truth for persistent application data.

Caching should be introduced selectively rather than applied to every database operation.

## 12. Background Task Processing

### 12.1 Celery and RabbitMQ

Celery and RabbitMQ are part of the MVP infrastructure for asynchronous task execution.

**Responsibilities:**

- Celery executes background tasks independently of HTTP request processing.
- RabbitMQ acts as the message broker, queuing and routing task messages.
- Celery Workers pick up and execute queued tasks.
- Celery Beat schedules periodic tasks when required.

**Configuration:**

- Broker: RabbitMQ (not Redis).
- Serialization: JSON (not pickle).
- Task acknowledgement: Enabled.
- Email retry policy: Bounded attempts and exponential backoff persisted in
  the Outbox; Celery does not apply a second retry policy.
- Worker concurrency: Configurable based on available resources.
- Result backend: Not required for email tasks; results are ignored where not needed.

### 12.2 Email Delivery Architecture

Verification and password-reset emails use an application-level Outbox
dispatcher and an `EmailProvider` abstraction.

**Architecture:**

- The business change (account and verification token, or password-reset
  token) and the encrypted Outbox message are committed in one transaction.
- Registration and resend invoke the dispatcher after commit and await its
  delivery attempt. If a worker has already claimed the message, the
  dispatcher returns without waiting for the worker's provider attempt, so the
  API response may precede the delivery outcome.
- Forgot-password does not attempt delivery in the request, so its response
  does not depend on account existence or provider availability. Celery Beat
  schedules a scan every 30 seconds; each scan selects at most 100 due pending
  messages, oldest first, and publishes them to workers. A backlog ahead of the
  message or delayed or unavailable workers can postpone its discovery and
  delivery.
- Celery tasks receive stable Outbox message IDs; workers retrieve and deliver
  messages through the application service.
- PostgreSQL owns delivery state, leases, attempt limits, and retry backoff.
  Celery is the execution/recovery mechanism, not a second retry policy.
- The configured provider is either the development console provider or
  Resend in production.

**Requirements:**

- Send plain-text email content; the provider contract does not yet support
  HTML or multipart messages.
- Handle provider errors and temporary delivery failures.
- Keep retry/attempt state in the Outbox delivery policy; do not add a second
  Celery retry policy.
- Never log passwords, reset tokens, verification tokens, or API keys.
- The backend must not depend directly on Resend throughout the application.

### 12.3 Task Reliability

**Error Handling:**

- Retryable provider and network failures: retry with bounded,
  database-persisted exponential backoff.
- RabbitMQ connection failures: Workers reconnect automatically.
- Worker restarts: Tasks are re-queued from RabbitMQ.
- Retry exhaustion: The Outbox message is marked failed in PostgreSQL.

**Idempotency:**

- Email tasks should be idempotent where practical.
- Duplicate task execution is possible (at-least-once delivery).
- Token validation and consumption happen in the backend to prevent misuse.

**Dead Letter Queue:**

- A Dead Letter Queue is not required for the MVP.
- Delivery failure state is persisted in the Outbox; Celery logs report task
  execution. Providers do not log message content or raw tokens, except the
  development console provider, which prints the full email body, including
  raw verification tokens, to stdout for both API and worker deliveries.
  Treat this output as sensitive.

## 13. Error Handling and Logging

The backend should implement consistent error handling.

Requirements:

- Centralized HTTP exception handling.
- Consistent API error response structure.
- Appropriate logging of application errors.
- Separation of internal errors from public API messages.
- No exposure of sensitive information in error responses or logs.

Business exceptions should be distinguishable from infrastructure and unexpected application errors.

## 14. Testing Strategy

The backend should support multiple testing levels.

### 14.1 Unit Tests

Test individual domain rules and application use cases.

Unit tests should avoid unnecessary external infrastructure dependencies.

### 14.2 Integration Tests

Test interactions with:

- PostgreSQL.
- Repository implementations.
- Redis where applicable.
- RabbitMQ and Celery task execution.
- Email service integration.
- Application module integrations.

### 14.3 API Tests

Test HTTP endpoints, including:

- Request validation.
- Response structures.
- Authentication.
- Authorization.
- Error handling.
- Main application workflows.

## 15. Backend Design Principles

The following principles guide backend implementation:

- **Single Responsibility** — each component should have a clearly defined responsibility.
- **Dependency Inversion** — inner layers must not depend on infrastructure implementations.
- **Encapsulation** — modules should protect their internal implementation.
- **Explicit Interfaces** — module interactions should be clearly defined.
- **Testability** — business logic should be testable independently of external infrastructure.
- **Pragmatism** — avoid unnecessary abstractions and complexity.
- **Consistency** — follow common patterns across modules.

## 16. Related Documents

- `SYSTEM_ARCHITECTURE.md`
- `DOMAIN_AND_DATABASE.md`
- `API_DESIGN.md`
- `AUTHENTICATION_AND_SECURITY.md`
- `INFRASTRUCTURE_AND_DEVOPS.md`
- `README.md`