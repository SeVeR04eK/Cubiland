# Docker and Infrastructure

The repository-root `docker-compose.yml` currently defines eight services:

| Service | Image/build | Host ports | Purpose and health |
|---|---|---|---|
| `db` | `postgres:16-alpine` | `127.0.0.1:5433` → 5432 | PostgreSQL application/test databases. `pg_isready` health check. |
| `redis` | `redis:7-alpine` | `127.0.0.1:6379` → 6379 | Redis used for rate limiting and account login throttling. `redis-cli ping` health check. |
| `rabbitmq` | `rabbitmq:3-management-alpine` | `127.0.0.1:5672` → 5672; management port defaults to 15672 | Message broker foundation. `rabbitmq-diagnostics ping` health check. |
| `storage` | `rclone/rclone:1.74` | None | S3-compatible storage for uploaded pictures, in a volume. The Compose file sets its address and keys for the API and the worker. |
| `api` | `backend/Dockerfile` | `127.0.0.1:8000` → 8000 | FastAPI development server with reload; waits for database, Redis, and RabbitMQ health. `/health/live` health check. |
| `celery_worker` | `backend/Dockerfile` | None | Processes email Outbox delivery tasks; waits for database, RabbitMQ, and Redis health. |
| `celery_beat` | `backend/Dockerfile` | None | Publishes the pending-Outbox recovery scan every 30 seconds; has a persistent schedule volume and waits for RabbitMQ health. |
| `frontend` | `node:24-alpine` | `127.0.0.1:3000` → 3000 | Vite dev server with hot reload; runs `npm ci` on start and proxies `/api` to `api`. |

PostgreSQL, Redis, RabbitMQ and the storage persist data in named volumes. The API and
Celery containers mount `./backend` at `/app`; the frontend container mounts
`./frontend` at `/app` and keeps its `node_modules` in a named volume. The API makes the initial email
delivery attempt after committing the business transaction; the worker handles
due retries and Beat republishes pending message IDs for recovery. Start both
services after applying database migrations and before registering accounts.

## Start the API and infrastructure

From the repository root:

```powershell
docker compose up -d --build api
docker compose ps
```

Compose starts the API's declared dependencies. Apply database migrations with
`docker compose exec api alembic -c alembic.ini upgrade head`.
Then start the email delivery worker and recovery scanner:

```powershell
docker compose up -d --build celery_worker celery_beat
```

To start every Compose service, including the email delivery worker, the
recovery scanner and the frontend dev server on http://localhost:3000, use:

```powershell
docker compose up -d --build
```

## Inspect, logs, restart, stop

```powershell
docker compose ps
docker compose logs -f api
docker compose logs --tail 100 db redis rabbitmq
docker compose restart api
docker compose stop
docker compose down
```

`docker compose down` preserves named volumes. `docker compose down -v`
deletes PostgreSQL, Redis, RabbitMQ, and Beat data, including the databases;
this is destructive and requires provisioning `cubiland_test` again.

Rebuild after dependency or Dockerfile changes:

```powershell
docker compose build api celery_worker celery_beat
```

The image runs Beat as the unprivileged `cubiland` user (UID 1000). An existing
`celery_beat_data` volume created by an older image that ran Beat as root keeps
its root-owned schedule files, and Beat cannot write them. Before starting Beat
on the new image, transfer ownership of that volume once (other volumes are not
touched):

```powershell
docker compose run --rm --no-deps --user root celery_beat chown -R 1000:1000 /celery
docker compose up -d --force-recreate api celery_worker celery_beat
```

The compose file has no production Compose override. Its API command enables
reload and its backend source is bind-mounted; use it for local development.
