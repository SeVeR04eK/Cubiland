# Environment Configuration

Settings are defined in `backend/src/core/config.py` using Pydantic Settings.
They load process environment variables and the repository-root `.env` file
(`PROJECT_ROOT/.env`); process variables take precedence. `.env.example` is the
tracked development template. Copy it to `.env` and do not commit the latter.

## Environment selection

`ENVIRONMENT` accepts `development` or `production` and defaults to
`development`. Production also requires explicitly configured trusted proxy
addresses, a secure JWT key, Redis, the login abuse HMAC key, and
`CORS_ORIGINS` with HTTPS origins only, among them the one of `FRONTEND_URL`.
Without it, users could sign in but not refresh their session. Use a
deployment secret store or protected environment variables for these values;
never paste real credentials into docs, source control, or logs.

## Email settings

| Variable | Development | Production |
|---|---|---|
| `EMAIL_PROVIDER` | Set to `console` in `.env.example`; default is `console`. | Must be `resend`; `console` fails settings validation. |
| `RESEND_API_KEY` | Not needed for the console provider. | Required for `resend`; store as a secret. |
| `EMAIL_FROM` | Not needed for the console provider. | Required for `resend`; configure a verified sender. |
| `EMAIL_OUTBOX_ENCRYPTION_KEY` | Optional; if unset, outbox encryption derives from `JWT_SECRET_KEY`. | Required, unique, stable, and at least 32 characters. |
| `FRONTEND_URL` | Defaults to `http://localhost:3000`; set to the origin of the frontend if changed. | Must be explicitly set to an HTTPS origin. |

Console email output contains a raw, single-use account-verification token
embedded in the `{FRONTEND_URL}/verify-email?token=...` link. It is
intentionally marked sensitive and is available only in development. It does
not mark accounts as verified by itself; the token must be submitted to
`POST /api/v1/auth/verify-email`.

The registration transaction stores an encrypted email delivery payload in
`identity_email_outbox` alongside the user and verification token. Only the
token hash is stored in the verification-token table. In development, keep
`EMAIL_OUTBOX_ENCRYPTION_KEY` unchanged while queued messages exist; if it is
unset, the current JWT secret is used to derive the encryption key. Production
must use a dedicated secret and retain it across restarts and deployments.
Drain queued messages before rotating the outbox key.

The `resend` provider sends the verification message through Resend's HTTP API.
`FRONTEND_URL`, which the links in the message start with, must be the
externally reachable origin of the frontend. A production launch using
`console`, missing Resend credentials, or an insecure/missing `FRONTEND_URL`
fails configuration validation. The URL accepts an optional trailing slash and
normalizes it; paths, query strings, fragments, and embedded credentials are
rejected.

If the initial delivery attempt fails, registration may return 503, but the
account, token hash, and encrypted delivery message remain committed atomically.
Resend returns 204 regardless of delivery outcome to avoid revealing account
status. Retryable messages remain pending for retry; permanent provider
rejections and exhausted attempts are marked failed. The retry script only
processes retryable messages it selects; it does not recover messages already
marked failed. For a permanent rejection or exhausted attempts, an unverified
account can request a fresh verification email through
`POST /api/v1/auth/resend-verification`.

Run `poetry run python scripts/retry_email_outbox.py` from `backend/` (or
`docker compose exec api python scripts/retry_email_outbox.py`) to process
retryable messages selected by the script. Delivery uses a two-minute
ownership lease and a database-owned policy of at most five provider attempts,
with a 30-second initial exponential backoff. Celery does not apply a second
retry policy. The outbox provides at-least-once delivery: a process crash after
provider acceptance but before marking the record sent may result in a
duplicate email.

## Application and Compose URLs

The example `.env` uses Docker Compose service names:

- `DATABASE_URL` and `TEST_DATABASE_URL`: PostgreSQL hostname `db`, port 5432.
- `REDIS_URL`: Redis hostname `redis`, port 6379.
- `CELERY_BROKER_URL`: RabbitMQ hostname `rabbitmq`, port 5672.

These names resolve only inside the Compose network. When running Uvicorn or
the provisioning/test commands directly on the host, override database and
Redis URLs with `127.0.0.1` and their published ports. PostgreSQL is published
on host port 5433.

## Other settings

The template documents all available values, including pool sizing, rate
limits, JWT and password-hashing parameters, CORS origins, compromised-password
checks, S3-compatible storage, and RabbitMQ. `DATABASE_URL` is mandatory;
most other development settings have defaults in `Settings`. The storage for uploaded
pictures needs all of `S3_ENDPOINT`, `S3_BUCKET`, `S3_ACCESS_KEY_ID` and
`S3_SECRET_ACCESS_KEY`, or none: then nobody can upload a picture. Docker Compose
sets them itself, for the storage that it starts. The four `STRIPE_*` settings belong
together in the same way, and `PREMIUM_ENABLED=true` needs them. Users can sign in with
Google once both `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` are set. Production
requirements are enforced by its model validator rather than by the template's
placeholder values.
