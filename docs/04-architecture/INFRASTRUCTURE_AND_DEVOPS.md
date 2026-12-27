# Infrastructure and DevOps

**Project:** Cubiland  
**Document:** Infrastructure and DevOps  
**Status:** Defined for MVP  
**Scope:** MVP and post-release deployment evolution

## 1. Overview

This document defines the infrastructure, containerization, environments, CI workflow, deployment approach, backups, monitoring and operational requirements for Cubiland.

The MVP uses a single VPS and Docker Compose. The infrastructure is intentionally kept simple; horizontal scaling and a full orchestration platform are not required at this stage.

## 2. Infrastructure Decisions

| Area | MVP Decision |
|---|---|
| Hosting | Single VPS |
| Operating system | Ubuntu Server 24.04 LTS |
| Container runtime | Docker Engine |
| Container orchestration | Docker Compose V2 |
| Reverse proxy / web server | Nginx |
| Backend runtime | FastAPI + Uvicorn |
| Database | PostgreSQL |
| Cache and rate-limit storage | Redis |
| Message broker | RabbitMQ |
| Background task processor | Celery |
| Celery workers | Celery workers for task execution |
| Celery Beat | Celery Beat for scheduled tasks |
| Email provider | Resend |
| Media storage | S3-compatible Object Storage |
| CI | GitHub Actions |
| Production CD | Deferred until after initial release |
| TLS certificates | Let's Encrypt |
| Firewall | UFW |

The VPS provider, instance size, production domain and Object Storage provider are deployment choices and are not fixed by this document.

## 3. Environments

The MVP uses two environments.

### 3.1 Development

Development is used for local implementation and testing.

- Run services locally with Docker Compose.
- Use development environment variables and credentials.
- Use a separate development database and Redis instance.
- Do not use production secrets or production user data.
- Support application reload and developer tooling where appropriate.

### 3.2 Production

Production runs on the VPS.

- Use Ubuntu Server 24.04 LTS.
- Run services using a production Docker Compose configuration.
- Use production-only secrets and environment variables.
- Persist PostgreSQL data using Docker volumes.
- Keep PostgreSQL and Redis inaccessible from the public internet.
- Expose only the required HTTP/HTTPS ports through Nginx.

A separate staging environment is not required for the MVP. It may be introduced when release validation needs a production-like environment.

## 4. Production Architecture

`docker-compose.prod.yml` describes the production deployment. How to install and update it is in [`DEPLOYMENT.md`](../06-deployment/DEPLOYMENT.md). It contains the following containers:

| Container | Responsibility |
|---|---|
| `nginx` | Serves the frontend static build, terminates HTTPS and proxies `/api/` requests to FastAPI |
| `certbot` | Renews the TLS certificate |
| `api` | Runs the FastAPI application using Uvicorn |
| `db` | Runs PostgreSQL and stores persistent application data |
| `redis` | Provides caching and transient rate-limit state |
| `rabbitmq` | Message broker for Celery background tasks |
| `celery_worker` | Executes queued background tasks |
| `celery_beat` | Schedules periodic tasks when required |
| `backup` | Saves the database every night, encrypted, to object storage |

Uploaded pictures are stored in an external S3-compatible Object Storage service and not in a container. Only the API and the Celery worker reach it. The images of the courses in the repository are served by Nginx as static files. For development, `docker-compose.yml` starts a storage of its own with rclone.

### 4.1 Network Exposure

- Nginx is the only application container exposed to the public network.
- Expose ports `80` and `443` as required for HTTP redirection and HTTPS.
- FastAPI is reachable by Nginx through an internal Docker network.
- PostgreSQL, Redis, and RabbitMQ are reachable only by services on the appropriate internal Docker network.
- Do not publish PostgreSQL, Redis, or RabbitMQ ports publicly.
- RabbitMQ management interface port (15672) is exposed only in development, not in production.
- The network `data` holds PostgreSQL, Redis and RabbitMQ and has no access to the internet. The network `web` connects Nginx with the API. Nginx has a fixed address there, which is the only one that the API trusts as a proxy.

### 4.2 Backend Instances

Run one FastAPI application container/instance for the initial MVP.

Additional backend instances may be introduced when traffic, availability requirements or resource utilization justify scaling. Nginx can then proxy to multiple backend instances.

## 5. Docker and Docker Compose

Docker Compose V2 manages the MVP services.

Requirements:

- Maintain a development Compose configuration and a production Compose configuration or clearly separated Compose overrides.
- Use explicit image versions; avoid relying on floating `latest` tags in production.
- Build the application from maintained Dockerfiles.
- Use non-root users inside application containers where practical.
- Define service dependencies and health checks.
- Use restart policies appropriate for long-running production services.
- Persist PostgreSQL data in a named Docker volume.
- Do not rely on a container's writable filesystem for persistent application data.
- Keep secrets out of Docker images and source control.
- Apply resource limits/reservations after selecting the VPS size and measuring application requirements.

Redis data is transient for the MVP. Redis is not the source of truth for user sessions, refresh-token records or application data.

RabbitMQ data is persisted using Docker volumes to survive container restarts. Celery Beat scheduler state is also persisted.

## 6. Nginx and HTTPS

Nginx is responsible for:

- Serving the built React frontend.
- Forwarding `/api/` requests to the FastAPI service.
- Redirecting HTTP traffic to HTTPS.
- Terminating TLS.
- Setting appropriate proxy headers.
- Sending the security headers of `AUTHENTICATION_AND_SECURITY.md`, section 13.3.1.
- Enforcing reasonable request body and timeout limits.
- Serving static assets efficiently.
- Sending pages and the service worker `/sw.js` with `Cache-Control: no-cache`, so that browsers notice a new version.

HTTPS is mandatory in production.

Use Let's Encrypt for TLS certificates, with Certbot or an equivalent ACME client for certificate issuance and renewal. Certbot tries twice a day to renew the certificate, and Nginx reloads it twice a day. The renewal must be monitored.

The preferred deployment serves the frontend and API from the same site/origin. This simplifies browser Cookie behavior and reduces cross-origin configuration.

## 7. Configuration and Secrets

Application configuration is supplied through environment variables.

Requirements:

- Keep `.env` files out of Git.
- Commit only example files containing placeholders, such as `.env.example`.
- Use separate configuration and credentials for development and production.
- Store production secrets on the VPS with restricted file permissions or use a deployment secret manager.
- Never bake secrets into Docker images or frontend builds.
- Rotate credentials when compromise is suspected.

### 7.1 Production Settings

The following environment variables must be explicitly configured in production. `docker-compose.prod.yml` sets `ENVIRONMENT`, `DATABASE_URL`, `FRONTEND_URL`, `CORS_ORIGINS`, `TRUSTED_PROXY_IPS`, `REDIS_URL`, `CELERY_BROKER_URL` and `EMAIL_PROVIDER` from the values in `.env.production.example`:

| Variable | Requirement |
|---|---|
| `ENVIRONMENT` | Must be set to `production` |
| `DATABASE_URL` | PostgreSQL connection string with `postgresql+asyncpg` scheme |
| `FRONTEND_URL` | Must be explicitly configured with HTTPS to the deployed frontend origin |
| `CORS_ORIGINS` | Must be explicitly configured with HTTPS origins only, and contain the origin of `FRONTEND_URL` in the form that browsers send: in lowercase, with Punycode, and without the default port. Needed even when the frontend and the API share one origin: session refresh and logout accept only these origins |
| `EMAIL_OUTBOX_ENCRYPTION_KEY` | Must be at least 32 characters and not a placeholder |
| `JWT_SECRET_KEY` | Must be at least 32 characters and not a placeholder |
| `TRUSTED_PROXY_IPS` | Must be explicitly configured |
| `REDIS_URL` | Must be configured (non-empty) for rate limiting |
| `LOGIN_ABUSE_HMAC_KEY` | Must be configured (non-empty) |
| `CELERY_BROKER_URL` | Must be configured (non-empty) |
| `EMAIL_PROVIDER` | Must be `resend` (not `console`) |
| `RESEND_API_KEY` | Must contain a configured provider credential |
| `EMAIL_FROM` | Required when `EMAIL_PROVIDER=resend` |

Secrets include, at minimum:

- PostgreSQL credentials.
- Redis credentials if enabled.
- RabbitMQ credentials.
- JWT signing secret.
- Resend API key.
- Object Storage credentials.
- Email outbox encryption key.
- Login abuse HMAC key.

The frontend must receive only public configuration values. Backend secrets must never be included in frontend environment variables or static assets.

## 8. Continuous Integration

GitHub Actions is the selected CI platform.

### 8.1 Pull Request Workflow

Backend CI runs for Pull Requests targeting `main` or `develop` and pushes to either branch.

The implemented backend workflow performs:

1. Dependency installation.
2. Backend Ruff linting and formatting checks.
3. Backend mypy type checking.
4. Backend pytest tests.
5. Alembic history and upgrade validation against a disposable PostgreSQL service.
6. Backend Docker image build validation.

Frontend CI runs on the same triggers and performs ESLint, Prettier,
TypeScript, Vitest, production build and Docker image build checks. It also
checks the production Compose file and the Nginx configuration.

The CI workflow validates the history of the Alembic revisions and their
upgrades against disposable PostgreSQL.

### 8.2 Branch Protection

Configure both `main` and `develop` to require Pull Requests and the `Backend CI / Backend checks` status check. Block direct pushes and bypasses on both branches. All checks in the backend job—Ruff linting and formatting, mypy, pytest, Alembic validation and Docker build—must pass before merging.

- Feature and fix branches are merged through Pull Requests.
- Required CI checks must pass before merge.
- Independent code review is not required for the solo-developer workflow. Do not require approving reviews or conversation resolution; open conversations do not block merging.
- Other branch-protection settings are optional if they do not prevent merging a solo-authored Pull Request after required CI passes.
- Configure these settings manually in GitHub; the workflow has no repository administration permissions.

### 8.3 CI Scope Before Release

Before the initial release, CI validates code and build artifacts only.

CI does not automatically deploy to the production VPS. Production deployment is performed through a controlled manual release procedure until the post-release CD stage is introduced.

## 9. Deployment Strategy

### 9.1 Initial MVP Release

The initial production release uses a controlled manual deployment process:

1. Merge validated changes into `main`.
2. Select the release commit.
3. Build the production images.
4. Back up the production database if an existing production database is being upgraded.
5. Set production environment variables, including `FRONTEND_URL` with the deployed HTTPS frontend origin and `CORS_ORIGINS` with the same origin.
6. Apply reviewed database migrations.
7. Start or update services with the production Compose configuration.
8. Import the course content with `scripts/import_courses.py` in the updated API container. It runs after the services, so that new lesson images are served before the lessons that use them. Never run it from an older release: that would restore old content and archive newer lessons.
9. Verify container health and application endpoints.
10. Review application and Nginx logs.

Do not deploy unreviewed code directly to production.

### 9.2 Post-Release CI/CD

Automatic CD is deferred until after the initial release.

The planned post-release pipeline may:

1. Run CI checks.
2. Build versioned Docker images.
3. Push images to GitHub Container Registry (GHCR).
4. Connect to the VPS through a restricted SSH deployment identity.
5. Pull the selected image versions.
6. Apply database migrations as a controlled deployment step.
7. Update services through Docker Compose.
8. Run health checks.
9. Stop or roll back the release if deployment verification fails.

The post-release pipeline must use protected GitHub environment secrets and must not expose deployment credentials to untrusted Pull Request workflows.

## 10. Database Migrations

Alembic manages PostgreSQL schema migrations.

Requirements:

- Commit migration files to Git.
- Review generated migrations before applying them.
- Validate migrations in CI against a disposable/test database.
- Apply migrations as an explicit deployment step.
- Back up production data before migrations that may be destructive or difficult to reverse.
- Do not rely on application startup to silently create or alter production schema.
- Keep migrations compatible with the deployment sequence where possible.

For changes requiring multiple deployment steps, prefer an expand-and-contract migration approach so that the currently running application and the next application version can coexist safely.

## 11. Database Backups and Recovery

### 11.1 Backup Strategy

PostgreSQL is the primary persistent data store and must be backed up.

The MVP backup policy is:

- Create a daily PostgreSQL logical backup using `pg_dump` (container `backup`, 03:30 UTC).
- Retain the latest 7 daily backups.
- Retain 4 weekly backups.
- Store backup copies outside the VPS in S3-compatible Object Storage.
- Protect backup access using separate credentials and restricted permissions.
- Encrypt backups before they leave the server, with a public key. The private key is not on the server, so that nobody who gets into the server or the storage can read them.
- Do not store backup credentials in the application container.

### 11.2 Recovery Validation

- Periodically restore a backup into a separate test database.
- Verify that the restored database can be accessed and that expected tables and records are present.
- Restore as described in [`DEPLOYMENT.md`](../06-deployment/DEPLOYMENT.md#backups).
- Treat an untested backup as unverified.

Redis does not require a separate backup for the MVP because it stores transient cache and rate-limit state, not authoritative application data.

The backup schedule and retention policy should be reviewed as data volume and recovery requirements grow.

## 12. Monitoring and Logging

MVP monitoring uses built-in service health checks, logs, error reports and calls from outside rather than a dedicated Prometheus/Grafana stack. How to set up the services for it is in [`DEPLOYMENT.md`](../06-deployment/DEPLOYMENT.md#monitoring).

### 12.1 Health Checks

- Define Docker health checks for services where meaningful.
- Check with `GET /health/live` that the API process responds. It checks no
  dependency, so use it to decide whether to restart a container.
- Check with `GET /health/ready` that the API can reach PostgreSQL, Redis, and
  RabbitMQ. It answers 200 or 503, with the status of each, within about three
  seconds. Use it to decide whether to send requests to a container.
- Nginx passes only `/health/ready` on, for a service that watches the site from
  outside. Send `/health/live` to the API container itself. Both are exempt from
  the rate limit.
- Ensure PostgreSQL health checks verify database readiness.
- Ensure Redis health checks verify that Redis responds.
- Ensure RabbitMQ health checks verify that the broker is accepting connections.
- Notice that Celery stopped: the task `monitoring.heartbeat` calls
  `HEARTBEAT_URL` every five minutes, and the service behind it raises the alarm
  when the call does not come.
- Use health status during manual deployment verification.

### 12.2 Logging

- Use Python application logging for backend events.
- Use Docker logging for container output.
- Use Nginx access and error logs.
- Prefer structured application logs.
- Configure Docker log rotation to prevent unbounded disk usage.
- Set appropriate log levels per environment.
- Avoid logging passwords, tokens, cookies, API keys or other secrets.

### 12.3 Error Tracking

Unhandled exceptions and entries of the level "error" go to Sentry when `SENTRY_DSN` is set. Without it, they are only in the log.

The browser does not talk to Sentry. It sends unexpected errors to `POST /api/v1/client-errors`, which writes them to the log, and they take the same way from there. So the Content Security Policy stays strict, and no script of a third party is loaded.

A report holds the type of the error, where in the code it happened, and the path that was requested. It holds no headers, cookies, bodies, queries or variables, and nothing about the user, because all of these can contain personal data. The same is true for the message of an exception in the backend, which can quote the database. The message of an error in the browser is kept, because its minified code says little by itself, but the API first removes queries and email addresses from it.

### 12.4 Visitors

Cubiland counts its visitors itself, so no script of a third party and no banner for cookies is needed.

- The browser sends the path of every page that stays open for a second. Ids that belong to a user are left out, and the first page also names the site that led there. A browser that asks not to be tracked (Global Privacy Control or Do Not Track) sends nothing.
- Redis counts pages and sites. To count people, the address and the name of the browser are hashed together with the day, and the hash goes into a HyperLogLog, which can tell only how many different ones there were. Nobody is recognised on the next day, and Redis forgets everything after three days.
- Celery copies the totals of the day to PostgreSQL every hour. Only these totals are kept.
- Search engines and other robots that name themselves are not counted.

People behind one address with the same browser count as one, and somebody with a phone and a computer counts as two. That is precise enough to see a trend.

### 12.5 Load

`load-test/run.sh` lets many people use the production setup at the same time; its [README](../../load-test/README.md) has the results. They decided two settings of `docker-compose.prod.yml`:

- The API runs in two processes (`API_PROCESSES`), because Python uses one processor for each.
- PostgreSQL does not compile queries (`jit=off`). For the trend of a user with 3,650 solves, compiling took longer than the query itself.

### 12.6 Additional Monitoring

Prometheus and Grafana are not required for the initial MVP. They may be introduced later when metrics justify the additional services.

## 13. Server Security

The production VPS must follow basic host-hardening practices:

- Keep Ubuntu security updates current.
- Configure UFW to allow only required inbound ports, normally SSH, HTTP and HTTPS.
- Use SSH key authentication.
- Disable SSH password authentication after key access has been verified.
- Disable direct root SSH login.
- Restrict SSH access where practical.
- Use a non-root administrative account with controlled sudo access.
- Do not expose Docker daemon TCP access publicly.
- Restrict permissions on environment and backup files.
- Monitor disk usage, especially Docker images, logs and database volumes.

SSH configuration changes must be tested with an active recovery session before closing the existing connection.

## 14. Resource Management and Scaling

The initial deployment uses one VPS and one backend instance.

Exact CPU, RAM and disk limits depend on the selected VPS size and must be measured rather than guessed.

Operational requirements:

- Monitor CPU, memory and disk usage.
- Configure container log rotation.
- Set reasonable application worker and connection-pool settings for the available resources.
- Keep PostgreSQL and Redis internal.
- Review PostgreSQL storage growth and backup size.
- Scale vertically before introducing unnecessary infrastructure complexity.

If traffic or availability requirements increase, consider multiple API instances behind Nginx, managed PostgreSQL, managed Redis or a separate worker tier.

## 15. MVP and Future Infrastructure

| Capability | MVP | Post-Release / Future |
|---|---|---|
| Hosting | Single VPS | Reassess as usage grows |
| OS | Ubuntu Server 24.04 LTS | Upgrade through supported LTS path |
| Containers | Docker Engine + Compose V2 | Reassess only if orchestration needs grow |
| Reverse proxy | Nginx | Retain or reassess |
| Backend instances | One | Multiple if required |
| Environments | Development + Production | Add Staging if needed |
| CI | GitHub Actions on Pull Requests | Retain |
| Production CD | Manual controlled release | Automated deployment via GHCR and SSH |
| Database migrations | Alembic, explicit deployment step | Automated controlled migration stage |
| Backups | Daily + weekly retention, off-VPS | Reassess RPO/RTO and backup strategy |
| Monitoring | Health checks, logs, Sentry and heartbeats | Add metrics if justified |
| Background jobs | Celery + RabbitMQ for email tasks | Additional task types if required |

## 16. Remaining Deployment Decisions

These values are intentionally left configurable until the relevant infrastructure is selected:

| Decision | Status |
|---|---|
| VPS provider and instance size | Select before deployment |
| Production domain | Select before deployment |
| S3-compatible Object Storage provider | Select to allow uploads of pictures |
| Exact CPU/RAM/disk limits | Set for selected VPS |
| Provider of the storage for backups | Select before deployment |
| SSH source-IP restrictions | Configure for deployment environment |
| Exact application worker and DB pool sizes | Tune against VPS resources |
| Production alerting destination | Emails of the services in `DEPLOYMENT.md`, section Monitoring |

## 17. Related Documents

- `SYSTEM_ARCHITECTURE.md`
- `BACKEND_ARCHITECTURE.md`
- `DOMAIN_AND_DATABASE.md`
- `API_DESIGN.md`
- `AUTHENTICATION_AND_SECURITY.md`
- `README.md`
- `decisions/ADR_TEMPLATE.md`
