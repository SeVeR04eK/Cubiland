# Troubleshooting

## Compose service is unhealthy or does not start

Check service status and logs:

```powershell
docker compose ps
docker compose logs --tail 100 db redis rabbitmq
```

Wait for dependencies to report `healthy`; the API's Compose dependencies use
health conditions. Check Docker Desktop/Engine availability and ensure
`POSTGRES_PASSWORD` and `RABBITMQ_PASSWORD` are configured in `.env`.

## Port already in use

The current host ports are 5433 (PostgreSQL), 6379 (Redis), 5672 and 15672
(RabbitMQ), and 8000 (API). Stop the conflicting process or adjust the
corresponding mapping in `docker-compose.yml`. If changing a host port, also
update the host-process URL and commands that connect to that service.

## Database connection or provisioning errors

- Confirm `db` is healthy with `docker compose ps` and inspect `docker compose
  logs db`.
- Use `db:5432` from containers and `127.0.0.1:5433` from the host.
- Ensure `DATABASE_URL` uses `postgresql+asyncpg`.
- Provisioning requires `TEST_DATABASE_URL` to target the local `cubiland_test`
  database and a role allowed to create it.
- Run `docker compose exec api alembic -c alembic.ini upgrade head` before API
  flows that use persisted identity tables.

## Redis connection errors

The application startup initializes Redis when `REDIS_URL` and
`LOGIN_ABUSE_HMAC_KEY` are configured. From Compose, use
`redis://redis:6379/0`; from a host process, use `redis://127.0.0.1:6379/0`.
Inspect Redis with `docker compose logs redis`.

## RabbitMQ and Celery

RabbitMQ is exposed at port 5672 and its management UI defaults to
<http://127.0.0.1:15672>. Check `docker compose logs rabbitmq` and verify
`RABBITMQ_USER`, `RABBITMQ_PASSWORD`, and `CELERY_BROKER_URL`. Celery workers
deliver due Outbox messages by stable ID, and Beat scans for pending messages
every 30 seconds. Registration and resend make their initial delivery attempt
through the API after the database transaction commits; the database owns
retry state and backoff. Worker/Beat availability is therefore needed for
recovery and retries, not for that initial attempt.

## Missing or invalid environment settings

Copy `.env.example` to `.env`; do not commit secrets. The process environment
overrides `.env`. Production requires a secure `JWT_SECRET_KEY`, `REDIS_URL`,
`LOGIN_ABUSE_HMAC_KEY`, explicit `TRUSTED_PROXY_IPS`, `EMAIL_PROVIDER=resend`,
Resend credentials, an HTTPS `API_BASE_URL` and `FRONTEND_URL`, and
`CORS_ORIGINS` with the origin of `FRONTEND_URL`. `EMAIL_PROVIDER=console` is
development-only and fails production configuration validation.

## Migration failure

Check PostgreSQL health and verify `DATABASE_URL` resolves from the process
running Alembic. Use `db` for a container and `127.0.0.1:5433` for the host.
Review the new revision and current state with:

```powershell
docker compose exec api alembic -c alembic.ini current
docker compose exec api alembic -c alembic.ini history
```

## Dependency installation errors

Use Python 3.14.x and install the development group from `backend/`:

```powershell
poetry install --with dev --no-root
poetry env info
```

If dependency versions change, rebuild the API image with
`docker compose build api`.

## Development verification message is not visible

Follow `docker compose logs -f api celery_worker` while registering. Check
that the local `.env` has `ENVIRONMENT=development` and
`EMAIL_PROVIDER=console`, then recreate the API, worker, and Beat containers
after changing `.env`:

```powershell
docker compose up -d --force-recreate api celery_worker celery_beat
```

Recreating the API container does not resend a verification email. Request a
fresh email with the address used to register:

```powershell
Invoke-RestMethod -Method Post `
  -Uri http://localhost:8000/api/v1/auth/resend-verification `
  -ContentType "application/json" `
  -Body '{"email":"registered@example.test"}'
```

The initial delivery attempt runs in the API request, so check the API logs
for this message. Worker logs apply to later retry attempts:

```powershell
docker compose logs -f api celery_worker
```

Copy the token only from the verification link in the marked sensitive
development email (`?token=...`) and submit it in the request body to
`POST /api/v1/auth/verify-email`.
For a host-run backend, the API process handles the initial delivery and prints
the development email; Celery worker and Beat processes handle retries and
recovery scans.

## Registration returns 503 while sending verification email

The account and one-time verification token remain persisted with an encrypted
outbox message. Check the sanitized provider failure event in the API logs and
fix the provider or console-output issue. The retry script processes retryable
messages selected by the script, after the 30-second initial backoff; the
two-minute lease applies to a message abandoned while processing:

```powershell
poetry run python scripts/retry_email_outbox.py
```

For a Compose API, use
`docker compose exec api python scripts/retry_email_outbox.py`. The command
does not recover messages marked failed after a permanent provider rejection
or exhausted attempts. While the account remains unverified, request a fresh
verification email with `POST /api/v1/auth/resend-verification`. Keep
`EMAIL_OUTBOX_ENCRYPTION_KEY` (or the development JWT secret used as its
fallback) stable until queued messages are delivered. The retry command does
not reveal message payloads; the development console provider still prints the
sensitive verification email to stdout.
