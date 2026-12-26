# Backend Getting Started

This is the end-to-end local setup guide for Cubiland's backend. Follow it
from top to bottom on a fresh checkout. The detailed configuration, database,
provisioning, Docker, and troubleshooting notes are linked throughout.

## 1. Prerequisites

- Git.
- Python 3.14.x. The backend requires `>=3.14,<3.15`.
- Poetry 2.x; the backend Docker image pins Poetry 2.5.2.
- Docker Desktop or Docker Engine with the Docker Compose V2 plugin.
- An available host TCP port 5433, 6379, 5672, 15672, and 8000 for the
  corresponding Compose services.

The backend has no additional native build dependency documented in its
`pyproject.toml` or Dockerfile.

## 2. Repository map

| Path | Purpose |
|---|---|
| `backend/src/main.py` | FastAPI app, lifecycle, middleware, API and process health route. |
| `backend/src/core/config.py` | Environment-backed settings and validation. |
| `backend/src/modules/identity/` | Identity domain, authentication use cases, persistence, API routes, and email providers. |
| `backend/scripts/provision_database.py` | Creates the dedicated integration-test database. |
| `backend/content/` and `backend/scripts/import_courses.py` | Course content files and the command that loads them. |
| `backend/Dockerfile` and root `docker-compose.yml` | Backend image and development infrastructure/API services. |
| `backend/alembic/` and `backend/alembic.ini` | Database migration environment and revisions. |
| `backend/tests/` | Backend unit, configuration, security, and PostgreSQL integration tests. |
| `.env.example` and `.env` | Tracked environment template and local ignored configuration, respectively. |
| `docs/` | Product, architecture, development, and startup documentation. |

## 3. Get the code and configure it

```powershell
git clone <repository-url>
Set-Location Cubiland
Copy-Item .env.example .env
```

Edit `.env` before starting services. Keep the Compose service hostnames in
the connection URLs when using Docker Compose. When changing the database
password, update `POSTGRES_PASSWORD`, `DATABASE_URL`, and `TEST_DATABASE_URL`
together so both database URLs use the same password. Replace the example
RabbitMQ password with a local-only value; do not commit `.env`. The
development email provider is already explicitly set to `console`. Its output
contains a sensitive, single-use verification token.

See [Environment Configuration](environment-configuration.md) for variable
requirements and the separate host-process configuration.

## 4. Start local infrastructure

From the repository root, start PostgreSQL, Redis, and RabbitMQ:

```powershell
docker compose up -d db redis rabbitmq
docker compose ps
```

Wait until all three report `healthy`. They are the infrastructure currently
used by the backend and its tests. See [Docker and services](docker.md) for
images, ports, health checks, and lifecycle commands.

## 5. Install Python dependencies

```powershell
Set-Location backend
poetry install --with dev --no-root
poetry run python --version
poetry run pytest --version
```

The Python version should be 3.14.x and pytest should print its installed
version. `--with dev` installs the configured Ruff, mypy, and pytest tooling.

## 6. Provision the test database

The Compose PostgreSQL service creates the main database on its first
initialization, but it does not create the separate `cubiland_test` database.
From `backend/`, run:

```powershell
$env:TEST_DATABASE_URL = "postgresql+asyncpg://cubiland:<local-password>@127.0.0.1:5433/cubiland_test"
poetry run python scripts/provision_database.py
```

Use the same local-only password configured as `POSTGRES_PASSWORD` in `.env`.
The script validates that this is a local `cubiland_test` database distinct
from `DATABASE_URL`; it is idempotent and does not drop existing databases.
Keep this host-accessible `TEST_DATABASE_URL` set in the PowerShell session for
host-run database tests. Remove it after testing if you no longer need it.

Details and safeguards are in [Database and migrations](database.md) and
[Provisioning](provisioning.md).

## 7. Apply database migrations

Return to the repository root and start the API container and its healthy
dependencies:

```powershell
Set-Location ..
docker compose up -d --build api
docker compose exec api alembic -c alembic.ini upgrade head
docker compose exec api alembic -c alembic.ini current
```

The migrations create the identity, profile, email and course tables
and seed the initial roles. Database migrations must be applied before
registering accounts.

Load the course content. The command can be repeated and only writes changes;
see the [content guide](../../backend/content/README.md):

```powershell
docker compose exec api python scripts/import_courses.py
```

To change courses at <http://localhost:3000/admin>, register an account and make it
an administrator:

```powershell
docker compose exec api python scripts/set_admin.py you@example.com
```

Start the email delivery worker and recovery scanner after migrations. They
process retries and recover pending messages; the API makes the initial
verification delivery attempt itself:

```powershell
docker compose up -d --build celery_worker celery_beat
```

## 8. Start and check the API

The previous command starts the API with the existing Compose development
command and source bind mount. Check it:

```powershell
docker compose ps
Invoke-RestMethod http://127.0.0.1:8000/health/ready
```

The `status` is `healthy` if the API can reach PostgreSQL, Redis, and RabbitMQ.
Otherwise the answer is 503, and `dependencies` names the unavailable service.
`/health/live` only confirms that the API process is responding. Open
<http://127.0.0.1:8000/docs> for Swagger UI or
<http://127.0.0.1:8000/redoc> for ReDoc.

### Optional: run the API directly with Poetry

Run infrastructure first and, from `backend/`, use host-accessible service
addresses rather than the Compose-only `db` and `redis` DNS names:

```powershell
$env:DATABASE_URL = "postgresql+asyncpg://cubiland:<local-password>@127.0.0.1:5433/cubiland"
$env:REDIS_URL = "redis://127.0.0.1:6379/0"
poetry run uvicorn src.main:app --reload --host 127.0.0.1 --port 8000
```

These process environment values override `.env`. Keep this process running
while using the API. The Compose workflow is recommended because its
environment file already uses the service names and ports appropriate inside
the Docker network.

## 9. Register and verify a development account

In Swagger UI, call `POST /api/v1/auth/register` with a unique email,
password, and username, or use:

```powershell
$registration = @{
  email = "player@example.test"
  password = "a sufficiently long passphrase"
  username = "player_one"
} | ConvertTo-Json
Invoke-RestMethod -Method Post `
  -Uri http://127.0.0.1:8000/api/v1/auth/register `
  -ContentType "application/json" -Body $registration
```

Registration creates an **unverified** account and awaits an initial
verification delivery attempt from the API through the selected provider.
With `EMAIL_PROVIDER=console`, inspect the API output
(`docker compose logs -f api` for Compose) and copy the token from the clearly
marked **SENSITIVE** development email. For a host-run backend, the API process
prints the development email directly. The Celery worker handles due retries
and the recovery scanner republishes pending outbox IDs. Submit the token to
the verification endpoint:

```powershell
$verification = @{ token = "<copied-token>" } | ConvertTo-Json
Invoke-RestMethod -Method Post `
  -Uri http://127.0.0.1:8000/api/v1/auth/verify-email `
  -ContentType "application/json" -Body $verification
```

The token expires after 24 hours, is stored only as a SHA-256 hash, and is
single-use. The delivery outbox is written atomically with the account and
verification token; its email payload is encrypted at rest. After the
transaction commits, the API invokes the shared outbox dispatcher and waits
for its delivery attempt. Provider failures are returned as service
unavailable; retryable failures remain available for the database-owned retry
policy, while permanent or exhausted failures are marked failed. The Celery
recovery scan republishes due outbox IDs. Delivery uses a
two-minute ownership lease and at most five provider attempts, with 30-second
exponential backoff; permanent provider rejections and exhausted retries are
marked failed. Delivery is at-least-once: a provider acceptance followed by a
process crash before recording success can result in a duplicate email.

Retry due or expired messages manually with:

```powershell
docker compose exec api python scripts/retry_email_outbox.py
```

For a host-run backend, run `poetry run python scripts/retry_email_outbox.py`
from `backend/`. A successful retry sends the original token. The message body
and raw token are never stored in plaintext. Keep the outbox encryption key
stable while messages are pending. Login before verification is rejected.
After verification, use
`POST /api/v1/auth/login`; the refresh token is delivered as an HttpOnly cookie,
and the response contains the access token.

**Never select `EMAIL_PROVIDER=console` outside development.** Production
configuration rejects it. For production, select `resend`, configure
`RESEND_API_KEY`, `EMAIL_FROM`, and an HTTPS `FRONTEND_URL`, and protect those
secrets in the deployment environment.

## 10. Celery and background tasks

Compose runs a Celery worker to process due retries by stable outbox ID and
Beat scans the database every 30 seconds to recover pending messages. The
database lease and retry state are authoritative; Celery does not apply a
second retry policy. The API writes business data and encrypted outbox payloads
in one transaction, then makes the initial delivery attempt after commit. The
periodic scan republishes due messages, including when a prior task publication
was lost. Ensure `CELERY_BROKER_URL` points to the configured RabbitMQ service.

## 11. Run tests and code checks

In a new PowerShell terminal, from `backend/`, with PostgreSQL and Redis
running and the test database provisioned, set host-accessible connection
URLs before testing. The repository `.env.example` uses service names that
are resolvable inside containers, not from host processes:

```powershell
$env:TEST_DATABASE_URL = "postgresql+asyncpg://cubiland:<local-password>@127.0.0.1:5433/cubiland_test"
$env:REDIS_URL = "redis://127.0.0.1:6379/0"
$env:TEST_RABBITMQ_URL = "amqp://cubiland:<local-password>@127.0.0.1:5672//"
poetry run pytest
poetry run pytest tests/unit/infrastructure/test_email_provider.py tests/unit/core/test_config.py
poetry run ruff check src tests alembic scripts
poetry run ruff format --check src tests alembic scripts
poetry run mypy src alembic scripts
Remove-Item Env:TEST_DATABASE_URL
Remove-Item Env:REDIS_URL
Remove-Item Env:TEST_RABBITMQ_URL
```

The test fixtures protect `cubiland_test` by validating its name and local
host, serializing runs, and resetting test tables. Never point
`TEST_DATABASE_URL` at a development or production database.

For common setup failures, see [Troubleshooting](troubleshooting.md).
