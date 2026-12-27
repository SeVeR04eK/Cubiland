# System Architecture

**Project:** Cubiland  
**Document:** System Architecture  
**Status:** Approved architectural direction  
**Scope:** MVP

## 1. Overview

Cubiland is a web-based speedcubing platform designed to help users learn, practice, track their solving performance, and manage their learning progress.

The MVP follows a **Modular Monolith architecture** with **Clean Architecture principles** on the backend. The system consists of a React frontend, a FastAPI backend, PostgreSQL, Redis, and S3-compatible Object Storage.

The application is deployed on a single VPS using Docker Compose, with Nginx acting as the reverse proxy and frontend web server.

This document describes the approved target architecture, not a claim that
every listed product capability is implemented. Identity API/application
flows are implemented; User Profiles creates the profile during registration
and exposes the authenticated user's own profile (`GET`/`PATCH /users/me`)
and settings (`GET`/`PATCH /users/me/settings`). Solving stores solves and solve
sessions, and Statistics calculates averages and trends from them. Object-storage
integration remains planned. Email verification and its Outbox/Celery delivery pipeline are
implemented.

## 2. High-Level Architecture

The system consists of the following components:

| Component | Technology | Responsibility / current status |
|---|---|---|
| Frontend | React, TypeScript, Vite | User interface and client-side interactions |
| Admin Panel | React | Course and lesson content management, visits |
| Scramble Generator | cubing.js | Generates 3×3×3 timer scrambles in the browser |
| Backend | Python, FastAPI | Business logic and API |
| Database | PostgreSQL | Persistent application data |
| ORM | SQLAlchemy 2.0 AsyncIO | Database access |
| Migrations | Alembic | Database schema migrations |
| Cache | Redis | Temporary cached data and rate limiting |
| Message Broker | RabbitMQ | Task queue and message routing for background jobs |
| Background Task Processor | Celery | Asynchronous task execution |
| Celery Workers | Celery | Execute queued background tasks |
| Celery Beat | Celery Beat | Scheduled periodic tasks |
| Email Provider | Resend | Transactional email delivery |
| Object Storage | S3-compatible storage | Profile pictures and lesson images that were uploaded |
| Web Server / Reverse Proxy | Nginx | Static file serving, HTTPS and API routing |
| Containerization | Docker | Application containerization |
| Orchestration | Docker Compose | Container lifecycle management |

## 3. Architecture Style

### 3.1 Backend — Modular Monolith

The backend follows a Modular Monolith architecture.

The application is deployed as a single backend service, while its internal structure is divided into independent business modules.

This approach provides:
- Clear separation of business responsibilities.
- Easier maintenance and testing.
- Lower operational complexity than microservices.
- Flexibility to evolve individual modules as the product grows.

### 3.2 Clean Architecture

The backend follows Clean Architecture principles.

The main architectural layers are:

- **Presentation Layer** — API endpoints, request validation and response handling.
- **Application Layer** — use cases and application orchestration.
- **Domain Layer** — business entities, rules and domain logic.
- **Infrastructure Layer** — database access, external services, caching and storage integrations.

Dependencies should point inward, keeping business logic independent of external frameworks and infrastructure.

## 4. Backend Modules

The backend is organized into business-oriented modules.

| Module | Responsibility / implementation status |
|---|---|
| Identity & Access | Implemented authentication, registration, sessions, and email verification |
| User Profiles | Implemented profile creation at registration and the current user's profile (`GET`/`PATCH /users/me`) and settings (`GET`/`PATCH /users/me/settings`), which the timer applies |
| Learning | Implemented published courses, sections and lessons, and each user's progress in them |
| Content Management | Course content import; administrative course, section and lesson management |
| Solving | Implemented solve records, solve history and solve sessions |
| Statistics | Implemented personal best, averages and trends of all solves or one session |
| Practice | Implemented the last results of the drills |
| Algorithms | Implemented the times of a user for each case of F2L, OLL and PLL |
| Data Export | Implemented download of everything that is kept about a user, read from the tables of the other modules by queries in the composition root |
| Progression | Implemented achievements, stars and levels, derived from what the other modules store |
| Shop | Implemented coins for lessons and achievements, and the looks that they buy |
| Analytics | Implemented daily counts of visitors, opened pages and referring sites, without anything about a single visitor |

Modules should maintain clear boundaries and communicate through well-defined interfaces.

## 5. Frontend Architecture

### 5.1 Technology Stack

- React
- TypeScript
- Vite
- React Router
- CSS Modules, with design tokens as CSS custom properties
- Lucide icons and the Rubik font, self-hosted

The frontend is a single application. The administrative interface is part of the same application and is only downloaded by those who open it.

### 5.2 State Management

The frontend uses:

- **TanStack Query** — server state, API data fetching, caching and synchronization.
- **Zustand** — shared client-side and UI state.
- **React Hooks** — local component state and reusable component logic.
- **React Context** — shared state where appropriate.

A service worker keeps the files of the app in the browser, so that it can be installed and opens without a connection ([ADR-0017](decisions/ADR-0017-own-service-worker.md)). It never stores answers of the API.

### 5.3 Application Areas

The frontend is planned to contain two main areas:

- **User Application** — learning courses, timer, solve history, statistics and profile.
- **Admin Panel** — course, section and lesson management, and visits.

The administrative interface is available under `/admin` and protected by role-based authorization.

## 6. Database and Data Storage

### 6.1 PostgreSQL

PostgreSQL is the primary persistent data store and the source of truth for application data.

SQLAlchemy 2.0 with AsyncIO is used for database access. Alembic manages schema migrations.

### 6.2 Redis

Redis is included in the MVP for caching and rate limiting.

It is not the authoritative storage for user accounts, course content or solve records. Persistent application data remains in PostgreSQL.

### 6.3 RabbitMQ

RabbitMQ is the message broker for Celery background tasks.

It queues and routes task messages between the FastAPI application and Celery
workers. PostgreSQL Outbox state, rather than RabbitMQ, is authoritative for
email delivery status and retry scheduling.

RabbitMQ is not used as a cache or for persistent application data.

### 6.4 Celery Background Tasks

Celery currently handles email Outbox retries and pending-message recovery.
Password reset, security notifications, maintenance tasks, and expensive
background calculations are future use cases, not currently implemented.

Verification registration and resend make their initial delivery attempt
through the shared dispatcher after the database transaction commits. Celery
tasks carry stable Outbox IDs; Beat scans for pending messages every 30
seconds. The Outbox owns leases, attempt limits, and backoff, so Celery does
not apply a separate retry policy.

### 6.5 Resend Email

Resend is the configured production transactional email provider. The
development console provider is also available. Email verification is the
currently implemented delivery use case; password reset, security
notifications, and other transactional email types are future capabilities.

### 6.6 Object Storage

An S3-compatible Object Storage service keeps the pictures that people upload. They go to it and come from it through the API. The images of the courses in the repository are static files that Nginx serves.

PostgreSQL stores the relevant metadata and storage references, while the actual files are stored in Object Storage.

The specific storage provider is TBD.

## 7. API Communication

The frontend communicates with the backend through a REST API.

- Data format: JSON.
- Transport: HTTPS.
- API version prefix: `/api/v1`.
- Backend framework: FastAPI.

WebSockets are not required for the MVP.

The timer runs on the client side. Completed solve results are sent to the backend for persistence and subsequent statistical analysis.

**Decision confirmed 2026-12-22:** The timer also works without an account. A visitor's solves stay in the page's memory and are never sent to the backend (DEC-021).

**Decision confirmed 2026-12-22:** Timer scrambles are generated in the browser with [cubing.js](https://js.cubing.net/cubing/) (npm package `cubing`), using `randomScrambleForEvent("333")`. It produces random-state scrambles in the style of the WCA. TNoodle was not chosen because it is a Java program and would need a separate service.

## 8. Authentication and Authorization

The application uses JWT-based authentication:

- Access Tokens.
- Refresh Tokens.

The system supports role-based access control.

At minimum, the following roles are required:

- **User** — access to standard platform functionality.
- **Admin** — access to administrative course and lesson management and to the number of visits.

Token lifecycle, storage, rotation and revocation policies are specified in `AUTHENTICATION_AND_SECURITY.md`.

## 9. Admin Panel and Content Management

**Decision confirmed 2026-12-22:** The admin panel is not part of the MVP. The course content is kept as files in the repository and loaded with a backend import command. The panel was added afterwards, and a course that is changed there no longer follows the files, as described in `decisions/ADR-0013-course-content-import.md`.

Administrators can:

- Create, edit and delete courses.
- Manage course sections and lessons.
- Add and edit lesson content, with pictures.
- Change the order of sections and lessons.
- Preview lessons.
- Publish, withdraw and archive courses and lessons.
- See how many people visit the site.

All administrative operations are performed through protected backend API endpoints.

## 10. Infrastructure and Deployment

### 10.1 Deployment Model

The MVP is deployed on a single VPS.

Docker Compose manages the application containers.

The specific VPS provider is TBD.

### 10.2 Nginx

Nginx acts as the single public entry point.

Its responsibilities include:

- Serving the built React frontend and, in the MVP, the lesson images.
- Reverse proxying API requests to FastAPI.
- Handling HTTPS.
- Routing incoming requests.

### 10.3 Deployment Components

The deployment consists of:

- Nginx
- React frontend static build
- FastAPI backend
- PostgreSQL
- Redis
- RabbitMQ
- Celery workers
- Celery Beat (if periodic tasks are required)

Object Storage is accessed as an external service.

## 12. High-Level Request Flow

The following describes the intended architecture. The email verification
flow, the course content management, solve recording and the upload of pictures
are implemented.

### 12.1 Standard API Request

1. The user interacts with the React frontend.
2. React sends an HTTPS request to the API.
3. Nginx forwards the request to FastAPI.
4. FastAPI processes the request through the appropriate application module.
5. The application accesses PostgreSQL and, when appropriate, Redis or Object Storage.
6. FastAPI returns a JSON response.
7. React updates the interface.

### 12.2 Solve Recording

1. The frontend generates a scramble with cubing.js and shows it to the user.
2. The user completes a solve using the client-side timer.
3. The frontend stores the completed solve in the browser, with an ID of its own, and sends it to the backend.
4. The backend validates and persists the solve in PostgreSQL. A repeated request with the same ID does not store it twice.
5. The frontend receives the response, removes its copy and updates the solves on screen. Until then the solve can be sent again.

### 12.3 Course Content Management

With the files of the repository:

1. Course content and lesson images are changed in the repository and reviewed in a pull request.
2. The import command validates the content files.
3. The command creates or updates the courses, sections and lessons in PostgreSQL.
4. Published content becomes available to users through the learning interface.

With the admin panel:

1. An administrator accesses `/admin`.
2. The backend verifies authentication and administrative permissions.
3. The administrator creates or edits course content.
4. The backend validates and persists the content in PostgreSQL.
5. Published content becomes available to users through the learning interface. The import leaves a course alone that was changed here.

### 12.4 Verification Email Delivery

1. Registration or resend creates the token and encrypted Outbox message in
   the same database transaction as the account-related changes.
2. After commit, the API awaits the shared dispatcher for the initial attempt.
3. If delivery fails transiently, the Outbox stores the next due time and
   attempt state; permanent or exhausted failures become terminal.
4. Celery tasks carry the Outbox message ID and use the same dispatcher.
5. Celery Beat scans for due messages every 30 seconds and republishes their
   IDs so pending messages can recover after a lost task publication.
6. Delivery is at-least-once; provider acceptance followed by a worker crash
   before the success state is committed can result in a duplicate email.

## 13. Architectural Principles

The system follows these principles:

- **Simplicity First** — avoid unnecessary infrastructure and architectural complexity in the MVP.
- **Modular Design** — organize backend functionality around clear business responsibilities.
- **Separation of Concerns** — isolate domain logic from frameworks and infrastructure.
- **Single Source of Truth** — PostgreSQL remains the authoritative persistent data store.
- **Security by Design** — protect user data and administrative operations.
- **Extensibility** — allow future features and infrastructure components without requiring a complete architectural redesign.

## 14. Future Scalability

The architecture allows future evolution, including:

- Additional learning methods and course types.
- More advanced statistics and performance analysis.
- Expanded administrative capabilities, such as the management of algorithms.
- Additional application modules.
- Infrastructure scaling when required by actual traffic.

Microservices and Kubernetes are not part of the MVP architecture.

## 15. Related Documents

- `BACKEND_ARCHITECTURE.md`
- `DOMAIN_AND_DATABASE.md`
- `API_DESIGN.md`
- `AUTHENTICATION_AND_SECURITY.md`
- `INFRASTRUCTURE_AND_DEVOPS.md`
- `README.md`