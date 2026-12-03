# Provisioning

`backend/scripts/provision_database.py` creates the dedicated PostgreSQL
database used by backend integration tests. It does **not** create application
tables or apply migrations; Alembic handles the schema.

## Prerequisites

- Docker Compose PostgreSQL service running and healthy.
- Backend dependencies installed with Poetry.
- `DATABASE_URL` and `TEST_DATABASE_URL` set. The test URL must use the
  `postgresql+asyncpg` driver, an explicitly allowed local hostname, the exact
  database name `cubiland_test`, and must differ from the application database.
- A PostgreSQL role with permission to create databases.

The committed `.env.example` uses service-host URLs for containers. From a
host PowerShell process, point `TEST_DATABASE_URL` at the mapped port:

```powershell
docker compose up -d db
Set-Location backend
poetry install --with dev --no-root
$env:TEST_DATABASE_URL = "postgresql+asyncpg://cubiland:<local-password>@127.0.0.1:5433/cubiland_test"
poetry run python scripts/provision_database.py
```

The script loads the repository `.env` and requires both URLs. It creates
`cubiland_test` only when absent, reports whether it created or found the
database, and does not drop or recreate an existing database. It validates
the target before connecting. Re-run it if the test database is manually
removed or the PostgreSQL data volume is deleted.
Keep the host `TEST_DATABASE_URL` override set while running host-side
database tests; remove it from the PowerShell session after testing.

## Verify and apply the application schema

Check PostgreSQL health with `docker compose ps` and inspect startup output
with `docker compose logs db`. Provisioning succeeds when the script reports
`cubiland_test` created or already exists. Apply application migrations
separately after the API container starts:

```powershell
docker compose exec api alembic -c alembic.ini current
docker compose exec api alembic -c alembic.ini upgrade head
```

The test fixtures create/reset their own tables in `cubiland_test`; do not
apply application migrations to that database. Never use a production or
development database as `TEST_DATABASE_URL`.
