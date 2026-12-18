# ADR-0007: Resend for Transactional Email

- **Status:** Accepted
- **Date:** 2026-11-22
- **Scope:** MVP

## Context

Cubiland requires transactional email for account verification and password recovery. The backend needs a provider that can be integrated through an API without operating its own mail server.

## Decision

Use **Resend** as the production transactional email provider for the MVP.
The backend decouples delivery through an `EmailProvider` contract and a
transactional Outbox. The initial verification-email attempt runs through the
application dispatcher after the database commit; Celery handles due retries
and recovery scanning. Password reset email uses the same Outbox and is
delivered by the Celery recovery scan rather than in the request.

## Alternatives Considered

- **Self-hosted mail server:** not selected for the MVP because operating mail delivery and sender reputation adds unnecessary work.
- **Other hosted providers:** not selected; Resend was chosen for its developer-oriented API and available free tier for early usage.

## Consequences

**Benefits**
- A provider contract allows delivery-provider replacement.
- The Outbox supports durable retries and recovery independent of the API
  process.
- Celery workers can scale independently for due delivery attempts.
- The same provider delivers verification and password-reset messages.

**Trade-offs**
- Delivery depends on an external provider and its current plan limits.
- A verified sending domain and DNS configuration are required for production delivery.

## Implementation Notes

Store the Resend API key only in backend environment/secrets configuration.
Resend delivers verification and password-reset email; other transactional
notifications remain planned. Configure domain verification and
DNS records, including SPF and DKIM, before production use. Recheck current
provider limits before relying on a free plan.

## Current Implementation Note

The Outbox stores encrypted email payloads and owns delivery state, lease,
attempt counting, and retry backoff. Registration and resend await the request-side
dispatcher's delivery attempt after committing the account/token/Outbox
transaction; if a worker has already claimed the message, the dispatcher
returns without waiting for the worker's provider attempt, so the response may
precede the delivery outcome.
Forgot-password only commits the token and Outbox message; the Celery scan
delivers it. Celery
tasks receive stable Outbox IDs; Celery does not apply a separate retry policy.
Delivery is at-least-once, not exactly-once.

## Related Documents

- `../AUTHENTICATION_AND_SECURITY.md`
- `../INFRASTRUCTURE_AND_DEVOPS.md`
