# Cubiland

**Cubiland** is a speedcubing platform designed to help cubers learn, practice, track their performance, and improve their solving skills.

The platform is being developed around the **3×3×3 Rubik’s Cube** and the **CFOP method**, with a focus on structured learning, deliberate practice, performance analytics, and gamification.

[![Figma](https://img.shields.io/badge/Figma-Design-F24E1E?logo=figma&logoColor=white)](https://www.figma.com/design/koIB4YZF2P1bfkXj0xOpLa/Cubiland-%E2%80%94-UX-UI-Design?node-id=1-845&t=kjRGJoPFvCzcoXBv-1)

---

## Project Overview

Cubiland aims to bring the key parts of a cuber's training workflow into one platform:

- **Learn** — study solving methods and algorithms.
- **Practice** — train solving skills and work on specific areas.
- **Track** — record solves and monitor performance over time.
- **Improve** — use statistics and progress insights to guide training.

The product scope and interface are being developed alongside the technical implementation. Features listed here describe the intended platform, not necessarily functionality that is already implemented.

## Technology Stack

### Backend

- **Python 3.14**
- **FastAPI** — API framework
- **SQLAlchemy 2.x** — database toolkit and ORM
- **Alembic** — database migrations
- **PostgreSQL** — relational database
- **asyncpg** — asynchronous PostgreSQL driver
- **Pydantic Settings** — application configuration
- **Celery** — background task processing foundation
- **Redis** — rate-limit counters, login-abuse throttling, and caching foundation
- **RabbitMQ** — message broker

### Frontend

- **React 19** with **TypeScript**
- **Vite** — dev server and production bundler
- **React Router** — client-side routing
- **TanStack Query** — server-state management
- **Zustand** — client-side state management
- **Vitest** and **React Testing Library** — tests
- **Playwright** — browser tests of the whole application
- **ESLint** and **Prettier** — linting and formatting

### Development & Infrastructure

- **Docker Compose** — local service orchestration
- **Poetry** — Python dependency management
- **Nginx** and **Certbot** — reverse proxy with HTTPS in production

## Architecture

The backend is organized around feature modules and separated into architectural layers:

- `domain` — domain models and business rules
- `application` — use cases and application logic
- `presentation` — API-facing components
- `infrastructure` — technical integrations and implementations

The [backend architecture](docs/04-architecture/BACKEND_ARCHITECTURE.md) describes the modules and what each folder contains.

## Repository Structure

```text
cubiland/
├── backend/
│   ├── alembic/
│   ├── content/
│   ├── src/
│   │   ├── composition/
│   │   ├── core/
│   │   ├── infrastructure/
│   │   ├── modules/
│   │   │   ├── algorithms/
│   │   │   ├── analytics/
│   │   │   ├── community/
│   │   │   ├── content_management/
│   │   │   ├── data_export/
│   │   │   ├── identity/
│   │   │   ├── learning/
│   │   │   ├── media/
│   │   │   ├── news/
│   │   │   ├── practice/
│   │   │   ├── premium/
│   │   │   ├── progression/
│   │   │   ├── reminders/
│   │   │   ├── shop/
│   │   │   ├── solving/
│   │   │   ├── statistics/
│   │   │   └── user_profiles/
│   │   └── shared/
│   ├── tests/
│   ├── Dockerfile
│   ├── pyproject.toml
│   └── poetry.lock
├── frontend/
│   ├── design/
│   ├── src/
│   │   ├── app/
│   │   ├── features/
│   │   ├── services/
│   │   └── shared/
│   ├── Dockerfile
│   ├── nginx/
│   ├── package.json
│   └── vite.config.ts
├── docs/
├── nginx/
├── load-test/
├── server/
├── docker-compose.prod.yml
└── docker-compose.yml
```

## Current Implementation

Implemented backend foundations include:

- A FastAPI application with centralized configuration and environment validation.
- Centralized logging and exception handling.
- CORS configuration and API routing.
- A centralized SQLAlchemy 2.0 async engine/session foundation, declarative metadata, and Alembic migration support.
- A Poetry-managed backend with Ruff linting and formatting, mypy type checking, and pytest configuration.
- A GitHub Actions backend CI workflow covering code quality checks, type checking, tests, migration validation, and Docker image builds.

Implemented Identity functionality includes:

- Registration.
- Email verification through a frontend link, and resending the verification email.
- Login by email or username.
- Access-token and refresh-token management.
- Logout and logout-all.
- Forgot-password and reset-password.
- A transactional email Outbox with Celery-based retry and recovery.

Implemented Learning functionality includes:

- Public endpoints for published courses, sections and lessons.
- Progress of signed-in users, who complete the lessons of a course one by one.
- Course content as YAML files in [`backend/content/`](backend/content/README.md), loaded with an import command.

Implemented Solving functionality includes:

- Saving, listing, viewing, correcting and deleting solves.
- Solve sessions that group them, each for the 2×2×2, the 3×3×3 or the 4×4×4.
- Statistics of one session or of all solves with one cube: personal best, mean, current and best averages, and solve times over time.

Implemented frontend foundations include:

- A Vite, React and TypeScript application with routing and a TanStack Query provider.
- ESLint, Prettier and Vitest with React Testing Library.
- A development proxy that serves the API from the frontend's origin.
- A multi-stage Docker image and a GitHub Actions frontend CI workflow.
- Design tokens from the Figma design system and shared UI components: buttons, inputs, cards, dialogs, toasts, and loading, empty and error displays.

The frontend shows the courses and lessons with the user's progress, and has a timer that saves solves in sessions and also works without an account. Saved solves can be reviewed, corrected and deleted in the solve history, and the statistics page shows the averages and how the times change. Learners practise algorithms and other drills, and get achievements and coins for a shop with looks for the cube and the timer.

## Getting Started

For the complete backend setup sequence—including environment configuration,
test database provisioning, migrations, Docker services, development email
verification, and tests—start with the [Backend Getting Started guide](docs/getting-started/README.md).

### Prerequisites

- Python 3.14.x
- Poetry 2.x
- Docker Desktop with Docker Compose
- Node.js 24.15+ and npm (for the frontend)

### Backend

Open a terminal in the `backend/` directory and install the dependencies:

```bash
poetry install --no-root
```

The minimal API application can be started with:

```bash
poetry run uvicorn src.main:app --reload
```

Check that the process responds:

```text
http://127.0.0.1:8000/health/live
```

Expected response:

```json
{
  "status": "alive"
}
```

`http://127.0.0.1:8000/health/ready` also checks PostgreSQL, Redis and RabbitMQ,
and answers 503 if one of them is unavailable.

### Frontend

Open a terminal in the `frontend/` directory, install the dependencies and
start the dev server:

```bash
npm install
npm run dev
```

The app runs on http://localhost:3000 and proxies `/api` to the backend on
port 8000. Docker Compose can run the same dev server instead: see
[Infrastructure](#infrastructure) and the [frontend README](frontend/README.md)
for scripts, configuration and the Docker image.

### Infrastructure

From the repository root, start the services defined in the Docker Compose configuration:

```bash
docker compose up -d
```

Check service status:

```bash
docker compose ps
```

Stop the services:

```bash
docker compose down
```

The backend's Celery integration is currently a placeholder; starting its container does not mean background task processing is fully configured.

## Documentation

Detailed project documentation is maintained in the [`docs/`](docs/) directory, including product discovery, requirements, design, architecture, and development-environment documentation.

## License

All rights reserved. See [`LICENSE`](LICENSE) for details.
