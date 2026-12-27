# Development Environment Setup

This document describes how to set up and run the Cubiland development
environment.

> **Current end-to-end startup instructions:** [Backend Getting Started](../getting-started/README.md).
> This file is retained for existing setup notes; the linked guide is the
> maintained entry point.

## Prerequisites

-   Docker and Docker Compose V2
-   Git
-   Python 3.14.x (for local backend development, optional if using
    Docker)
-   Poetry 2.x
-   Node.js 24.15+ (`frontend/.nvmrc` pins 24; 22.22.2+ also works) and npm,
    for local frontend development

## Quick Start with Docker

The recommended way to run the development environment is using Docker
Compose.

### 1. Clone the Repository

``` bash
git clone <repository-url>
cd Cubiland
```

### 2. Configure Environment Variables

Copy the example environment file and configure it:

``` bash
cp .env.example .env
```

Edit `.env` with your local configuration. The default values work for
Docker Compose:

-   Database: `db:5432`
-   Redis: `redis:6379`
-   RabbitMQ: `rabbitmq:5672`
-   API: <http://localhost:8000>
-   RabbitMQ Management UI: <http://localhost:15672>

### 3. Start Services

Start all services:

``` bash
docker compose up -d
```

This starts:
- PostgreSQL 16 (container port 5432; host port 5433)
- Redis 7 (port 6379) 
- RabbitMQ with Management Plugin (ports 5672, 15672) 
- FastAPI Backend (port 8000) 
- Celery Worker (no published host port)
- Celery Beat (no published host port)

### 4. Verify Services

Check that all services are running:

``` bash
docker compose ps
```

Access the API: 
- API: <http://localhost:8000> 
- API Documentation: <http://localhost:8000/docs> 
- RabbitMQ Management UI: <http://localhost:15672> (use credentials from .env)

### 5. Stop Services

Stop all services:

``` bash
docker compose down
```

To also remove volumes:

``` bash
docker compose down -v
```

## Service Details

### PostgreSQL

-   Image: `postgres:16-alpine`
-   Default database: `cubiland` (created automatically on first initialization)
-   Default user: `cubiland`
-   Container port: 5432
-   Host port: 5433 (bound to `127.0.0.1`)
-   Data persisted in Docker volume `postgres_data`

The `cubiland` development database is created automatically when PostgreSQL
is initialized through Docker Compose using the `POSTGRES_DB` environment
variable. This only applies when the data directory is initially empty.

### Redis

-   Image: `redis:7-alpine`
-   Port: 6379
-   Data persisted in Docker volume `redis_data`

### RabbitMQ

-   Image: `rabbitmq:3-management-alpine`
-   AMQP port: 5672
-   Management UI port: 15672
-   Data persisted in Docker volume `rabbitmq_data`
-   Default user: `cubiland`
-   Default vhost: `/`

### FastAPI Backend

-   Built from `./backend/Dockerfile`
-   Port: 8000
-   Hot reload enabled for development
-   Source code mounted from `./backend`
-   Depends on db, redis, rabbitmq

### Celery Worker

-   Built from `./backend/Dockerfile`
-   Processes email Outbox delivery tasks by stable message ID
-   Source code mounted from `./backend`
-   Depends on db, redis, rabbitmq

### Celery Beat

-   Built from `./backend/Dockerfile`
-   Scans for pending Outbox messages every 30 seconds and republishes their IDs
-   Schedule persisted in Docker volume `celery_beat_data`
-   Depends on rabbitmq

The API makes the initial verification-email delivery attempt after committing
the account, token, and encrypted Outbox record. The worker and Beat are used
for due retries and pending-message recovery.

## Local Development (Without Docker)

For local development without Docker, you need to run services
separately:

### Backend

``` bash
cd backend
poetry install --no-root
poetry run uvicorn src.main:app --reload --port 8000
```

### Backend Tests

Run the complete backend test suite from the `backend` directory:

``` bash
poetry run pytest
```

Use verbose output or run an individual test file:

``` bash
poetry run pytest -v
poetry run pytest tests/unit/core/test_config.py
```

Database integration tests require the dedicated local PostgreSQL database
`cubiland_test`. They reject other database names, non-local hosts, and the
configured application database URL before making schema changes. The regular
Compose PostgreSQL service can host this separate database; test setup resets
the test model tables before each test and drops them afterward. A PostgreSQL
advisory lock serializes test fixtures that share this database, including
parallel pytest workers or separate test runs. Do not run unrelated schema
changes against `cubiland_test` while tests are active.

#### Provisioning the Test Database

**Important:** The `cubiland_test` database is **not** created automatically by Docker Compose. While PostgreSQL automatically creates the main `cubiland` database via the `POSTGRES_DB` environment variable on first initialization, the separate test database requires explicit provisioning.

To provision the test database, start PostgreSQL and run the provisioning script from the backend directory:

```bash
docker compose up -d db
cd backend
poetry run python scripts/provision_database.py
```

This script creates the `cubiland_test` database if it doesn't exist. It is:
- **Idempotent**: Safe to run multiple times
- **Non-destructive**: Never drops or recreates an existing database
- **Validated**: Checks the `postgresql+asyncpg` driver, exact `cubiland_test`
  database name, an explicitly allowed local hostname, and that it differs
  from the database named by `DATABASE_URL`

Run this command once during initial local setup. Run it again if:
- `cubiland_test` is manually deleted
- The PostgreSQL data volume is reset (`docker compose down -v`)

**Host vs. Container URLs:**
- The example `.env` file uses the Docker service hostname `db:5432` for containers
- When running pytest from the host machine, use the published port `127.0.0.1:5433`

PowerShell example for host machine testing:

```powershell
$env:TEST_DATABASE_URL = "postgresql+asyncpg://cubiland:your_local_password@127.0.0.1:5433/cubiland_test"
```

**Security:** Never point `TEST_DATABASE_URL` at a development or production
database. The shared URL validation used by application Settings, the
provisioning command, and test fixtures enforces the local host, exact test
database name, asyncpg driver, and application-database separation before the
provisioning command connects.

**CI:** GitHub Actions provisions `cubiland_test` automatically with the same
script before running tests.

When running the API with Compose, manage migrations from the API container:

```bash
docker compose exec api alembic -c alembic.ini history
docker compose exec api alembic -c alembic.ini revision --autogenerate -m "describe schema change"
docker compose exec api alembic -c alembic.ini upgrade head
docker compose exec api alembic -c alembic.ini downgrade -1
```

The backend image runs as the unprivileged `cubiland` user (UID 1000) and the
Compose services bind-mount `./backend` at `/app`. Docker Desktop (Windows and
macOS) bind mounts are writable regardless of UID. On a Linux host where the
checkout is owned by a different UID, run commands that write into the
checkout, such as `revision --autogenerate`, as the checkout owner so the
generated migration is writable and owned by you:

```bash
docker compose exec --user "$(id -u):$(id -g)" api alembic -c alembic.ini revision --autogenerate -m "describe schema change"
```

For local backend development, run the equivalent commands from `backend/`
with Poetry. The application loads `DATABASE_URL` from the repository `.env`
file or the process environment. The example URL uses Compose's `db:5432`
hostname; when running Poetry outside Compose, use `127.0.0.1:5433` instead.

```bash
poetry run alembic -c alembic.ini history
poetry run alembic -c alembic.ini revision --autogenerate -m "describe schema change"
poetry run alembic -c alembic.ini upgrade head
poetry run alembic -c alembic.ini downgrade -1
poetry run pytest tests/integration
```

Review generated migrations before applying them. The request-scoped session
dependency only manages session cleanup; use explicit transaction boundaries
such as `async with session.begin()` in application operations.

Application logs use readable console output in development and structured
JSON output in production. Both structlog and standard-library log records
use the centralized logging configuration.

### Frontend

From the `frontend/` directory:

``` bash
npm install
npm run dev
```

The Vite dev server runs on http://localhost:3000, the backend's default
`FRONTEND_URL`, and proxies `/api` to the backend at
`http://127.0.0.1:8000`. Set `API_PROXY_TARGET` in `frontend/.env.local`
to use another backend address. Alternatively, `docker compose up -d
frontend` runs the same dev server in Docker. Scripts, configuration and
the Docker image are described in the
[frontend README](../../frontend/README.md).

### External Services

You must run PostgreSQL, Redis, and RabbitMQ locally or use cloud
services. Update `.env` with appropriate connection strings.

## Environment Variables

See `.env.example` for all available environment variables. Key
variables:

-   `ENVIRONMENT`: development/production
-   `DATABASE_URL`: PostgreSQL `postgresql+asyncpg` connection string
-   `DATABASE_POOL_SIZE`, `DATABASE_MAX_OVERFLOW`, `DATABASE_POOL_TIMEOUT`,
    `DATABASE_POOL_RECYCLE`, `DATABASE_ECHO`: SQLAlchemy connection pool and
    SQL logging controls
-   `REDIS_URL`: Redis connection string
-   `TRUSTED_PROXY_IPS`: comma-separated direct proxy IP addresses or CIDR
    networks allowed to supply forwarding headers. Development defaults to
    loopback addresses; production must explicitly set the actual trusted proxy
    IP addresses or CIDR networks.
-   `LOGIN_RATE_LIMIT`: SlowAPI login limit, default `5/minute`
-   `REGISTER_RATE_LIMIT`: SlowAPI registration and resend-verification limit, default `3/hour`
-   `EMAIL_VERIFICATION_RATE_LIMIT`: SlowAPI email-verification limit, default `5/hour`
-   `PASSWORD_RESET_RATE_LIMIT`: SlowAPI forgot/reset-password limit, default `3/hour`
-   `REFRESH_RATE_LIMIT`: SlowAPI refresh limit, default `10/minute`
-   `DATA_EXPORT_RATE_LIMIT`: SlowAPI limit for downloading all data of a user, default `10/hour`
-   `DEFAULT_API_RATE_LIMIT`: default API limit, default `100/minute`
-   `CHAT_ENABLED`: whether users can write to each other at `/community/chat`, default `false`
-   `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`: the client for signing in with Google, off while both are empty
-   `BLUETOOTH_ENABLED`: whether the timer can be connected with timers and cubes, default `false`
-   `SENTRY_DSN`, `HEARTBEAT_URL`: optional monitoring in production; leave both empty for development
-   `LOGIN_ABUSE_LIMIT`: failed login count that triggers account throttling
-   `LOGIN_ABUSE_WINDOW_SECONDS`: account-throttle TTL
-   `LOGIN_ABUSE_HMAC_KEY`: production HMAC secret used to derive Redis account keys; must be non-empty in production
-   `COMPROMISED_PASSWORD_CHECK_ENABLED`: enable Pwned Passwords screening
-   `COMPROMISED_PASSWORD_API_URL`: k-anonymity provider range endpoint
-   `COMPROMISED_PASSWORD_TIMEOUT_SECONDS`: provider timeout
-   `CELERY_BROKER_URL`: RabbitMQ connection string for Celery
-   `JWT_SECRET_KEY`: Secret for JWT signing
-   `RESEND_API_KEY`: Resend email API key (placeholder for development)
-   `FRONTEND_URL`: origin of the frontend, used for the links in emails
-   `CORS_ORIGINS`: comma-separated origins that may call the API, and the
    only ones from which a session can be refreshed or ended. Production must
    set it explicitly, with HTTPS origins only and the one of `FRONTEND_URL`
    among them.

## Troubleshooting

### Port Conflicts

If ports are already in use, modify the port mappings in
`docker-compose.yml` or stop conflicting services.

### Database Connection Issues

Ensure the database service is healthy before starting the API:

``` bash
docker compose up -d db
docker compose logs db
```

### RabbitMQ Connection Issues

Check RabbitMQ logs:

``` bash
docker compose logs rabbitmq
```

Access the management UI at <http://localhost:15672> to verify queues
and connections.

### Rebuilding Containers

After changes to `./backend/Dockerfile` or dependencies:

``` bash
docker compose build api celery_worker celery_beat
```

The image runs Beat as the unprivileged `cubiland` user (UID 1000). An existing
`celery_beat_data` volume created by an older image that ran Beat as root keeps
its root-owned schedule files, and Beat cannot write them. Before starting Beat
on the new image, transfer ownership of that volume once (other volumes are not
touched):

``` bash
docker compose run --rm --no-deps --user root celery_beat chown -R 1000:1000 /celery
docker compose up -d
```

## Git Workflow

See [GIT_WORKFLOW.md](GIT_WORKFLOW.md) for the branching strategy and
pull request process.

### GitHub Branch Protection

Configure protection manually for both `main` and `develop`.

**Required settings:**

- Require a Pull Request before merging and block direct pushes or bypasses.
- Require the `Backend CI / Backend checks` status check to pass. It covers Ruff lint and formatting, mypy, pytest, Alembic migration validation, and the Docker build; all must pass.
- Do not require approving reviews or enable `Require conversation resolution`. Independent code review is not required for the solo-developer workflow, and open conversations must not block merging.

These settings allow the developer to merge their own Pull Request once all required CI checks pass. Other branch-protection settings are optional if they do not conflict with this workflow. The required status check can be selected after Backend CI has completed successfully at least once on GitHub.
