# ADR-0011: Celery for Background Task Processing

- **Status:** Accepted
- **Date:** 2026-11-23
- **Scope:** MVP

## Context

Cubiland requires asynchronous background task execution for operations that should not block HTTP requests, particularly email delivery for account verification and password reset. The backend needs a reliable task processing system that can handle retries, scheduling, and independent execution from the HTTP server.

## Decision

Use **Celery** as the background task processing framework for work executed
independently of HTTP requests. The current verification-email flow makes its
initial delivery attempt synchronously through the application dispatcher
after the Outbox transaction commits; Celery handles due retries and recovery
scanning.

## Alternatives Considered

- **FastAPI BackgroundTasks:** not selected because tasks are tied to the HTTP request lifecycle and do not survive server restarts.
- **RQ (Redis Queue):** not selected; Celery provides more mature scheduling and retry capabilities.
- **Custom background threads:** not selected due to complexity in reliability, monitoring, and scaling.

## Consequences

**Benefits**
- Independent tasks can execute without tying all work to HTTP request
  handling. Initial verification-email delivery intentionally remains part of
  the registration/resend request.
- Independent worker processes can be scaled separately from the API.
- Worker execution and scheduling; email retry timing is owned by the
  transactional Outbox rather than Celery retries.
- Celery Beat supports scheduled periodic tasks.
- Clean separation between application logic and task execution.

**Trade-offs**
- Additional operational complexity with worker processes.
- Requires a message broker (RabbitMQ).
- Task execution is at-least-once, not exactly-once.

## Implementation Notes

### Configuration

- **Broker:** RabbitMQ (not Redis).
- **Serialization:** JSON (not pickle for security).
- **Task acknowledgement:** Enabled.
- **Email retry policy:** Bounded attempts and exponential backoff persisted
  in the Outbox database state; Celery does not apply a second retry policy.
- **Worker concurrency:** Configurable based on available resources.
- **Result backend:** Not required for email tasks; results are ignored where not needed.

### Current Implementation

- Celery application initialization belongs in the infrastructure layer.
- Email Outbox task definitions are registered in the infrastructure layer.
- Tasks receive stable Outbox message IDs, not raw email payloads.
- Registration and resend write business changes and encrypted Outbox payloads
  atomically, then call the same application dispatcher after commit.
- Forgot-password writes the reset token and encrypted Outbox payload
  atomically and leaves delivery to the Beat scan and workers.
- Workers use that dispatcher; PostgreSQL owns leasing, attempts, and retry
  backoff. Beat scans pending messages every 30 seconds.
- Celery-specific code must not leak into domain logic.

### Delivery Retry Policy

- Retryable provider failures and timeouts use bounded exponential backoff
  persisted in the Outbox.
- RabbitMQ connection failures: Workers reconnect automatically.
- Pending-message scans recover due Outbox records even if task publication
  failed or was lost.
- Retry exhaustion: the Outbox message enters its failed terminal state.
- Email tasks should be idempotent where practical.
- A Dead Letter Queue is not required for the MVP.

### Primary Use Cases

- Current: verification email retries, password-reset email delivery, and
  pending-Outbox recovery.
- Planned: other transactional email workflows.
- Future scheduled maintenance tasks.
- Future expensive background calculations.

## Related Documents

- `../BACKEND_ARCHITECTURE.md`
- `../AUTHENTICATION_AND_SECURITY.md`
- `../INFRASTRUCTURE_AND_DEVOPS.md`
- `ADR-0012: RabbitMQ as Message Broker`
