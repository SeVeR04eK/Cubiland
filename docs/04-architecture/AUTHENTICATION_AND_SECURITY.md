# Authentication and Security

**Project:** Cubiland  
**Document:** Authentication and Security  
**Status:** Defined for MVP  
**Scope:** MVP

## 1. Overview

This document defines authentication, session management, authorization and application security requirements for Cubiland.

The backend implements credential verification, token issuance, session
lifecycle, email verification, password recovery, and access control.

### 1.1 Security Principles

- Apply defense in depth.
- Never store plaintext passwords or refresh tokens.
- Keep authentication and authorization decisions on the backend.
- Use short-lived Access Tokens and rotating Refresh Tokens.
- Revoke sessions when credentials or account security are compromised.
- Do not expose secrets or sensitive authentication data in API responses or logs.
- Validate all untrusted input.
- Use HTTPS in production.

## 2. Password Security

### 2.1 Password Hashing

Passwords are hashed using **Argon2id**.

Requirements:

- Use a maintained Argon2id implementation.
- Keep password hashing and verification implementations in the Identity Infrastructure layer; do not make the Domain depend on the hashing library.
- The Domain `PasswordHash` value object represents an opaque encoded hash and does not validate the algorithm-specific format.
- Generate a unique cryptographically random salt for each password.
- Store the encoded password hash, including the algorithm parameters and salt.
- Never store plaintext passwords.
- Never log passwords.
- Verify passwords using the password-hashing library's verification function.
- Rehash passwords on successful login when stored parameters are outdated.

Argon2id parameters must be configurable and selected for the production environment using current security guidance and deployment resources.

### 2.2 Password Policy

MVP password requirements:

- Minimum length: 8 characters.
- Maximum length: 128 characters.
- Allow long passphrases.
- Do not require arbitrary combinations of uppercase letters, digits or special characters.
- Reject commonly used and known-compromised passwords.
- Do not silently truncate passwords.

The same policy applies to registration and password reset.

## 3. JWT Access Tokens

### 3.1 Configuration

| Property | Decision |
|---|---|
| Token type | JWT Access Token |
| Signing algorithm | HS256 |
| Lifetime | 15 minutes |
| Transport | `Authorization: Bearer <token>` |
| Frontend storage | In-memory only |

The signing secret must be generated using a cryptographically secure random generator, stored outside source control and supplied through environment configuration. It must not be reused for unrelated cryptographic purposes.

### 3.2 Claims

Access Tokens include the following claims:

| Claim | Purpose |
|---|---|
| `sub` | User UUID |
| `sid` | Current session UUID |
| `iss` | Expected token issuer |
| `aud` | Expected API audience |
| `iat` | Issued-at timestamp |
| `exp` | Expiration timestamp |
| `jti` | Unique token identifier |

The backend validates the signature, allowed algorithm, issuer, audience, expiration and required claims. The backend must not trust a token merely because it can be decoded.

The user's current role and account status must be enforced by backend authorization logic. Role changes must not depend solely on potentially stale client-side state.

### 3.3 Access Token Lifecycle

- Access Tokens are short-lived and expire after 15 minutes.
- When an Access Token expires, the frontend requests a new token using the Refresh Token flow.
- Access Tokens are held in application memory and are not persisted in `localStorage` or `sessionStorage`.
- On application startup, the frontend may use the Refresh flow to establish a new in-memory Access Token.
- Each Access Token's `sid` identifies the individual persisted refresh-token session record that issued it. Refresh rotation revokes that record and creates a replacement with a new session ID, so Access Tokens issued for the previous session become invalid immediately, before their normal 15-minute expiry. Clients must replace the in-memory Access Token with the one returned by the refresh response.

## 4. Refresh Tokens and Session Persistence

### 4.1 Storage

Refresh Tokens are persisted through the `RefreshSession` entity (`identity_refresh_sessions` table) in PostgreSQL.

The database stores a cryptographic hash of each Refresh Token, never the plaintext token.

A session record includes, at minimum:

- `id` — UUID session identifier.
- `user_id` — owning user.
- `token_hash` — hash of the current Refresh Token.
- `token_family_id` — identifier for the token family.
- `expires_at` — expiration timestamp.
- `revoked_at` — nullable revocation timestamp.
- `created_at` — creation timestamp.
- `last_used_at` — nullable timestamp of the rotation that used the token.
- `replaced_by_session_id` — nullable reference to the replacement session/token record, if modeled as a separate record.

The exact relational representation must remain consistent with `DOMAIN_AND_DATABASE.md`. If token rotation is modeled as multiple token records within a session family, the schema must preserve the ability to identify and revoke the entire family.

### 4.2 Refresh Token Configuration

| Property | Decision |
|---|---|
| Token type | Opaque, cryptographically random token |
| Lifetime | 30 days |
| Storage | Hash in PostgreSQL |
| Transport | HttpOnly Cookie |
| Rotation | Required on every successful refresh |
| Reuse detection | Required |

Refresh Tokens are opaque random values, not JWTs. This allows the backend to enforce server-side session state and revocation.

### 4.3 Refresh Token Rotation

Every successful refresh operation performs the following steps:

1. Read the Refresh Token from the configured HttpOnly Cookie.
2. Validate the token by hashing it and locating the corresponding active database record.
3. Verify that it has not expired or been revoked.
4. Invalidate the presented token.
5. Generate a new cryptographically random Refresh Token.
6. Persist only its hash and link it to the same token family.
7. Issue a new Access Token and set the replacement Refresh Token Cookie.
8. Commit the rotation atomically.

The database transaction must prevent the same Refresh Token from being successfully rotated more than once. Use row-level locking or an equivalent concurrency-safe conditional update.

A failed or rolled-back rotation must not leave the user with an invalidated old token and no usable replacement.

### 4.4 Reuse Detection

If a previously rotated or revoked Refresh Token is presented again, the backend treats it as possible token theft:

- Identify the associated `token_family_id`.
- Revoke all active tokens/sessions in that family.
- Reject the refresh request.
- Require the user to authenticate again.

The event should be logged as a security event without logging the token itself.

### 4.5 Refresh Token Expiration

A newly issued Refresh Token has a 30-day lifetime. A successful rotation issues a replacement with a new 30-day expiration.

If the Refresh Token expires, the user must log in again.

### 4.6 Session Revocation

The backend supports:

- Revoking the current session on logout.
- Revoking all sessions on logout-all.
- Revoking all sessions after a password reset or password change.
- Revoking a token family after Refresh Token reuse detection.
- Administrative/security revocation when required.

Protected requests must not continue to be authorized solely on the basis of a valid JWT if its associated session has been revoked. The backend validates the session identified by the `sid` claim, using PostgreSQL and/or a carefully invalidated Redis cache. This enables revocation to take effect before the Access Token's natural expiration.

## 5. Token Transport and Cookie Security

### 5.1 Access Token

- The frontend stores the Access Token in memory only.
- Requests to protected API endpoints send it using the `Authorization: Bearer` header.
- It is not stored in browser persistent storage.

### 5.2 Refresh Token Cookie

The Refresh Token is delivered in a Cookie with these attributes:

- `HttpOnly`
- `Secure` in production
- `SameSite=Lax`
- Restricted `Path`, preferably the authentication refresh/logout path where practical
- Explicit expiration/max-age consistent with the 30-day token lifetime

The cookie must be cleared when the corresponding session is logged out or invalidated.

The frontend must not attempt to read the Refresh Token Cookie.

### 5.3 Deployment Origin

The preferred deployment is a same-origin application: Nginx serves the frontend and proxies `/api/` to FastAPI under the same site.

If the frontend and API use separate origins, the deployment must explicitly configure credentialed CORS, cookie behavior and CSRF protection. Cross-site cookie requirements must be reviewed before deployment; `SameSite=Lax` is intended for the same-site deployment model.

## 6. Email Verification

### 6.1 Email Provider

**Resend** is the selected transactional email provider for the MVP.

Registration and resend commit the account/token changes and encrypted Outbox
message in one database transaction, then await the shared application
dispatcher for the initial delivery attempt. Celery workers process due
retries by Outbox ID, and Beat periodically republishes pending IDs for
recovery. The Outbox database state owns delivery attempts, leases, and
backoff; Celery does not apply a second retry policy.

The Resend API key is stored in environment configuration and must never be committed to source control or exposed to the frontend.

The free plan may be used during MVP development within the provider's current limits. Domain verification and DNS configuration, including SPF and DKIM, are deployment tasks.

### 6.2 Verification Flow

1. The user registers with an email address and password.
2. The backend creates the account in an unverified state.
3. The backend generates a cryptographically random, single-use verification token.
4. The backend stores only the token hash and its expiration in PostgreSQL;
   the raw token is included in the encrypted Outbox payload.
5. After commit, the API awaits the shared Outbox dispatcher for an initial
   delivery attempt through the configured provider.
6. If delivery fails, the committed Outbox record is updated: retryable
   failures remain eligible under the database-owned retry policy, while
   permanent or exhausted failures are marked failed. Celery workers and Beat
   provide retry and recovery execution.
7. The email contains a "Verify my email" link to
   `{FRONTEND_URL}/verify-email?token=<url-encoded-token>`. The frontend
   extracts the token and submits it in the JSON body to
   `POST /api/v1/auth/verify-email`; `GET` requests never consume tokens.
8. The backend validates the token and atomically verifies the account and
   consumes the token.

Verification token lifetime: **24 hours**.

### 6.3 Verification Requirements

- Verification tokens are single-use.
- Only token hashes are stored.
- Expired or previously used tokens are rejected.
- `POST /api/v1/auth/resend-verification` issues a replacement token and
  invalidates previous unused tokens in the same transaction.
- Registration and resend await the request-side dispatcher's delivery
  attempt after the account/token/Outbox transaction has committed. If a
  Celery worker has already claimed the message, the dispatcher returns
  without waiting for the worker's provider attempt, so the response may
  precede the delivery outcome.
- A registration delivery failure maps to HTTP 503. The committed Outbox
  record stays pending for a scheduled retry only if the failure is retryable
  and attempts remain; permanent provider rejections and exhausted attempts
  are recorded as failed and are not retried automatically, so a 503 does not
  guarantee a retry.
- Resend requests are rate-limited and always return HTTP 204. Responses do
  not disclose whether an account is missing, inactive, or already verified,
  or whether the initial delivery attempt failed; a failed attempt is logged
  and left to the Outbox retry policy.
- Protected application functionality requires a verified email.
- Registration and verification responses must not expose sensitive account data.

Invalid, expired, and consumed tokens receive the same HTTP 400 response. The
token must not be written to application logs or analytics.

## 7. Password Reset

**Status: Implemented.** Reset-token digests are persisted against the owning
Identity account with creation, expiry, and consumption timestamps. Consumption
uses a conditional database update so concurrent attempts cannot both succeed.

### 7.1 Endpoints

| Method | Endpoint | Description |
|---|---|---|
| POST | `/api/v1/auth/password/forgot` | Request a password-reset email |
| POST | `/api/v1/auth/password/reset` | Set a new password using a reset token |

### 7.2 Reset Flow

1. The user submits `{"email": "..."}`. The endpoint returns HTTP 204 with an empty body whether or not an active account exists.
2. For an active account, the backend locks the account row, invalidates its active reset tokens, and creates a cryptographically random, single-use token in one transaction. Concurrent requests for the same account serialize on this row lock, so only the newest token remains usable.
3. Only the SHA-256 digest is stored in PostgreSQL. The raw token is included only in the encrypted Email Outbox payload. The plain-text email links to the frontend at `{FRONTEND_URL}/reset-password?token=...`; this repository does not yet implement that frontend route, so the frontend must provide it and read the `token` query parameter.
4. The reset email is queued in the same transaction as the token. The shared Celery Beat Outbox scanner discovers pending messages every 30 seconds and dispatches them through the configured email provider. Retryable delivery failures use the Outbox's bounded retry policy; permanent failures and exhausted attempts are marked failed. The forgot-password request does not synchronously send email, keeping its response independent of account existence and provider availability.
5. The frontend submits `{"token": "...", "new_password": "..."}` to the reset API. The backend checks that the token is usable before calling the compromised-password checker or hashing the new password; it rechecks and conditionally consumes the token in the transaction that updates the password and revokes all active Refresh Sessions. Password checks and hashing happen outside database locks.
6. Invalid, expired, and consumed tokens receive the same generic HTTP 400 response. Invalid passwords receive HTTP 422. Reset requests and confirmations are rate-limited.

Reset token lifetime defaults to **15 minutes** and is configured by `PASSWORD_RESET_TOKEN_MINUTES`.

The current email provider contract supports plain-text messages only; reset emails therefore contain a user-facing clickable URL as plain text rather than a multipart HTML version.

The API must not reveal whether an email address is registered. Reset requests and attempts must be rate-limited.

### 7.3 Changing the Password

`POST /api/v1/auth/password/change` changes the password of a signed-in user.

- The user enters the current password, because an open session alone does not prove who is using it. A wrong one counts in the same account throttle as a failed sign-in, so a stolen session gives nobody more guesses.
- The new password passes the same checks as at registration.
- The transaction that saves it revokes every Refresh Session, invalidates open reset links, deletes an email change that waits for its link, and queues an email that tells the owner.

### 7.4 Changing the Email Address

1. The user submits the new address and the password to `POST /api/v1/auth/email/change`. An address that an account already uses is refused with HTTP 409. The endpoint therefore tells a signed-in user whether an address is registered, as registration does; its rate limit is the one of the sign-in.
2. The backend stores the new address with the SHA-256 digest of a random token and queues the link to the new address. The link is valid for 24 hours. A user has one open change at most, so asking again replaces the earlier link.
3. The link opens `{FRONTEND_URL}/confirm-email?token=...`, and the frontend submits the token to `POST /api/v1/auth/email/confirm`. The session is not required, because the link may be opened on another device.
4. The transaction that saves the new address deletes the change, invalidates open reset links, and queues an email that tells the old address. Sessions stay open, because the password is still the same.

Until step 4 the user signs in with the old address.

### 7.5 Signing In with Google

Users can sign in with a Google account once `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` are set. The server does the whole exchange with OpenID Connect (authorization code with PKCE); why is recorded in [ADR-0018](decisions/ADR-0018-google-sign-in-on-the-server.md).

- `state`, `nonce` and the PKCE verifier of an attempt stand in an encrypted `HttpOnly` cookie for ten minutes. Only the browser that left can come back, and only once.
- Cubiland asks for `openid email` and keeps two things of the answer: `sub`, the number that Google never gives to anyone else, and the address. The tokens of Google are not stored.
- The ID token comes directly from Google over TLS, so its signature is not checked. Issuer, audience, expiry, nonce and `email_verified` are.
- A user is found by `sub`, never by the address, because an address can get another owner.
- An account that has the address already is connected only with its password. If its address was never confirmed, someone else can have registered it: then the owner of the Google account gets it, the password is deleted, and all sessions end.
- A session that begins with Google is like any other (section 4).

Changing the email and deleting the account need the password, because an open session alone does not prove who is using it. A user without a password shows the connected Google account in its place. Which Google account came back stands in a second encrypted cookie, also for ten minutes. Connecting and disconnecting need the password and tell the owner by email. The last way in cannot be removed.

## 8. Session Management

### 8.1 Multiple Sessions

A user may have multiple active sessions simultaneously, for example on a desktop and a mobile device.

Each device/session has its own Refresh Token and session record.

### 8.2 Session Endpoints

| Method | Endpoint | Description |
|---|---|---|
| POST | `/auth/logout` | Revoke the current session |
| POST | `/auth/logout-all` | Revoke all sessions belonging to the authenticated user |
| POST | `/auth/refresh` | Rotate the current session's Refresh Token |
| GET | `/auth/sessions` | List the open sessions of the user |
| DELETE | `/auth/sessions/{session_id}` | Revoke one open session of the user |

Logout must revoke the current server-side session and clear the Refresh Token Cookie.

Logout-all must revoke all active sessions for the authenticated user and clear the current Refresh Token Cookie.

So that users recognize their sessions, each one keeps the name of the browser and of the system, such as "Firefox" and "Android". They are read from the `User-Agent` header at sign-in and at every refresh. The header itself, the IP address and the location are not stored.

Password reset and password change revoke all active sessions. The user must authenticate again on each device.

## 9. Authorization (RBAC)

### 9.1 Roles

The MVP uses two roles:

- `USER`
- `ADMIN`

The role is stored in PostgreSQL and enforced by backend authorization logic.

### 9.2 Authorization Rules

- `USER` can access permitted user functionality and their own private resources.
- `ADMIN` can access administrative content-management operations and the number of visits. An administrator is a user with this additional role.
- Users cannot change their own role.
- Role changes are performed only with `scripts/set_admin.py` on the server. No endpoint changes roles. They apply to the next request, because the role is read from the database and is not part of the access token.
- Ownership checks are required independently of role checks.
- Frontend route protection is a usability measure, not an authorization boundary.

A separate fine-grained permission entity/system is not required for the MVP.

## 10. CSRF Protection

Refresh Token authentication uses Cookies, so state-changing Cookie-authenticated endpoints require CSRF protection.

MVP requirements:

- Set the Refresh Token Cookie with `SameSite=Lax`.
- Set `HttpOnly` and `Secure` in production.
- Validate the `Origin` header against the configured trusted frontend origin for state-changing requests.
- Require a CSRF token in a dedicated request header for `/auth/refresh`, `/auth/logout` and `/auth/logout-all`.
- Use a secure double-submit CSRF pattern: the CSRF value is available to the frontend separately from the HttpOnly Refresh Token Cookie, and the backend verifies that the submitted header matches the expected CSRF cookie/token.
- Rotate or invalidate CSRF state as appropriate when the authentication session changes.
- Never place the Refresh Token itself in a readable Cookie or CSRF header.

The CSRF token is not an authentication credential and does not replace Refresh Token validation.

## 11. CORS

CORS is configured through environment-specific settings.

Requirements:

- Allow only explicitly configured frontend origins.
- Do not use `Access-Control-Allow-Origin: *` with credentialed requests.
- Enable credentials only for trusted origins that require Cookie-based authentication.
- Allow only required methods: `GET`, `POST`, `PATCH`, `PUT`, `DELETE`, and `OPTIONS` for preflight.
- Allow only required headers, including `Authorization`, `Content-Type` and the configured CSRF header.
- Do not reflect arbitrary Origin values.
- Keep development and production origin allowlists separate.

The preferred same-origin Nginx deployment minimizes the need for cross-origin browser requests.

## 12. Rate Limiting

Redis is used for distributed rate-limit counters. **SlowAPI** is the selected rate-limiting integration for FastAPI.

Initial MVP limits:

| Endpoint / Operation | Initial Limit |
|---|---:|
| Login | 5 requests / minute |
| Register | 3 requests / hour per IP |
| Forgot Password | 3 requests / hour per IP |
| Reset Password | 3 requests / hour per IP |
| Email Verification | 5 requests / hour per IP |
| Resend Verification | 3 requests / hour per IP |
| Refresh | 10 requests / minute |
| Other API endpoints | 100 requests / minute |

These are initial configuration values, not permanent security guarantees. They must be configurable and reviewed using production traffic and abuse signals.

Additional requirements:

- Apply limits to relevant authentication and email operations.
- Return `429 Too Many Requests` when a limit is exceeded.
- Use trusted proxy configuration when determining client IP addresses; do not blindly trust arbitrary forwarded headers.
- Avoid relying only on IP-based limits where account- or token-based controls are also practical.
- Redis is used for transient rate-limit state, not as the source of truth for sessions or token revocation.

Failed login responses use the same HTTP 401 response for missing accounts,
incorrect passwords, inactive accounts, and unverified accounts. Internal
security events retain the reason without exposing account state to the caller.
Login locks the account row while validating credentials and creating a session,
so a concurrent password reset either revokes that session or causes stale
credentials to be checked against the new password hash.

## 13. Application Security

### 13.1 Input Validation and Injection

- Validate all request data using backend schemas.
- Use SQLAlchemy parameterized queries and ORM operations.
- Do not construct SQL by concatenating untrusted input.
- Validate UUIDs, enum values, lengths, numeric ranges and resource relationships.
- Enforce authorization and ownership checks after identifying the requested resource.

### 13.2 XSS

- Rely on React's default output escaping.
- Avoid rendering untrusted HTML.
- If rich HTML rendering becomes necessary, sanitize it with a maintained sanitizer and a strict allowlist.
- Send a strict Content Security Policy (section 13.3.1).
- Do not store authentication tokens in browser persistent storage.

### 13.3 HTTPS and Transport

- Require HTTPS in production.
- Terminate TLS at Nginx or the selected trusted ingress.
- Redirect HTTP to HTTPS.
- Use secure Cookie attributes in production.
- Configure trusted proxy headers correctly so FastAPI understands the original request scheme and client information.

#### 13.3.1 Security Headers

Nginx adds these headers to the app and to the answers of the API. They are set in `frontend/nginx/app.conf`, and HSTS in `nginx/templates/default.conf.template`. The Vite dev server does not send them.

| Header | Effect |
|---|---|
| `Content-Security-Policy` | Scripts, styles, images and requests only from the own origin; no inline scripts or styles; no embedding in other pages |
| `Strict-Transport-Security` | HTTPS without a first request over HTTP, for one year. Subdomains are not included |
| `Referrer-Policy: strict-origin` | Other pages and logs never see a path, which may hold a token from an email |
| `X-Content-Type-Options: nosniff` | Files are used only as the type that they are sent as |
| `Permissions-Policy` | No access to the camera, the microphone, the location, USB or payments. Bluetooth is allowed for the own pages, where the browser asks the user for each device |
| `Cross-Origin-Opener-Policy`, `Cross-Origin-Resource-Policy` | Other sites cannot reach the window or load files of the app |

A feature that loads something from another origin or uses one of these devices has to extend the policy, and only by what it needs.

### 13.4 Secrets and Environment Configuration

Secrets include:

- JWT signing secret.
- Resend API key.
- Database credentials.
- Redis credentials, where configured.
- Object-storage credentials.

Requirements:

- Load secrets from environment or a deployment secret manager.
- Keep local environment files out of source control.
- Provide safe example environment files containing placeholders only.
- Never expose secrets in frontend bundles, API responses, logs or error messages.
- Rotate secrets when exposure is suspected.

### 13.5 Logging and Monitoring

Log security-relevant events, including:

- Successful and failed authentication attempts.
- Email verification completion.
- Password reset completion.
- Session creation and revocation.
- Refresh Token reuse detection.
- Authorization failures.
- Rate-limit events.

Never log:

- Plaintext passwords.
- Access Tokens or Refresh Tokens.
- Cookie values.
- Password-reset or verification tokens.
- What follows "?" in the address of a request, where Google puts the code of a sign-in.
- API keys, signing secrets or database credentials.

Logs should include useful event metadata without recording sensitive credential material.

### 13.6 Error Handling

- Return generic authentication failure messages where detailed responses could enable account enumeration.
- Do not expose stack traces or internal exception details to clients.
- Use the common API error response structure defined in `API_DESIGN.md`.
- Record diagnostic details only in appropriately protected server logs.

## 14. Account and Credential Lifecycle

- Registration creates an account that must complete email verification before accessing protected application functionality.
- Password changes require the current authenticated session and the current password (Section 7.3).
- Password reset uses the single-use reset flow in Section 7.
- Password reset and password change revoke all active Refresh Sessions.
- Email changes require the password and a link sent to the new address (Section 7.4); they are not ordinary profile updates.
- The account email used for identity belongs to `User`; user-facing usernames belong to `UserProfile` in the User Profiles module.
- Users cannot grant themselves administrative privileges.
- Deleting an account asks for the password, like the changes in Section 7. The account's row is deleted in one transaction, and the database deletes every row that references it. Access tokens stop working at once, because each request loads the account.

### 14.1 Retention

What an account no longer needs is deleted every night at 02:30 UTC by the Celery Beat task `identity.cleanup.delete_expired`:

| Data | Deleted |
|---|---|
| Refresh Sessions, also those that were revoked or replaced | When they expire |
| Verification links, reset links and email changes | When they expire |
| Emails in the Outbox that were sent | 7 days after sending |
| Emails in the Outbox that failed for good | 30 days after they were given up |

A Refresh Session stays until it expires even after it was replaced, because its token shows that somebody has stolen it. Afterwards no browser can send the token any more: the cookie expires together with it. Everything else is kept until the user deletes it or the account.

## 15. Security Configuration Summary

| Setting | MVP Decision |
|---|---|
| Password hashing | Argon2id |
| Password length | 8–128 characters |
| Access Token | JWT, HS256 |
| Access Token lifetime | 15 minutes |
| Refresh Token | Opaque random token |
| Refresh Token lifetime | 30 days |
| Refresh Token storage | Hash in PostgreSQL |
| Refresh Token rotation | Every successful refresh |
| Refresh Token reuse detection | Revoke token family |
| Refresh Token transport | HttpOnly, Secure, SameSite=Lax Cookie |
| Access Token transport | Bearer header; frontend memory only |
| Email provider | Resend |
| Email verification token lifetime | 24 hours |
| Password reset token lifetime | 15 minutes |
| Session model | Multiple concurrent sessions |
| Roles | USER, ADMIN |
| CSRF | Origin validation + CSRF token |
| CORS | Explicit origin allowlist |
| Rate limiting | SlowAPI + Redis |

## Stage 3 Implementation Notes

The implemented MVP authentication surface is registration, login, refresh,
logout, logout-all, email verification, resend verification, and password
reset. Password reset requests persist the token and encrypted Outbox payload
atomically, then rely on the shared Celery Beat scanner for delivery. Password
confirmation consumes the token, changes the password, and revokes sessions in
one transaction.
Registration and resend persist an encrypted Outbox message with their
business changes, commit, and await the initial delivery attempt. Celery
workers and Beat handle due retries and pending-message recovery.

SlowAPI is attached to FastAPI and uses Redis in production. Development uses
isolated in-memory counters. Production configuration requires non-empty
`REDIS_URL`, `LOGIN_ABUSE_HMAC_KEY` and `CELERY_BROKER_URL` values;
Redis failures at startup or during application operation are not silently
treated as disabled rate limiting.

The configured limits are:

- `POST /auth/register`: 3 requests per hour per client IP.
- `POST /auth/verify-email`: 5 requests per hour per client IP
  (`EMAIL_VERIFICATION_RATE_LIMIT`).
- `POST /auth/resend-verification`: 3 requests per hour per client IP.
- `POST /auth/password/forgot` and `/auth/password/reset`: 3 requests per hour per client IP each.
- `POST /auth/login`, `/auth/password/change`, `/auth/email/change` and `/auth/account/delete`: 5 requests per minute each.
- `GET /users/me/data`: 10 requests per hour (`DATA_EXPORT_RATE_LIMIT`).
- `POST /auth/email/confirm`: 5 requests per hour per client IP
  (`EMAIL_VERIFICATION_RATE_LIMIT`).
- `POST /auth/refresh`: 10 requests per minute.
- Other API endpoints: 100 requests per minute.

Login, and a change of the password or the email address, additionally record
failed credentials in a Redis account throttle. The
account identifier is normalized and HMAC-SHA256 keyed; raw email addresses are
not used as Redis keys or logs. The counter expires after
`LOGIN_ABUSE_WINDOW_SECONDS`. Successful login clears the counter. Redis
unavailability fails login closed with HTTP 503 rather than silently disabling
the control.

Client-IP extraction only accepts forwarding data when the direct peer belongs
to `TRUSTED_PROXY_IPS`. Forwarded chains are parsed as IP addresses and walked
from the trusted side. Malformed chains are ignored and the direct peer address
is used.

Security events use the existing `structlog` pipeline. Authentication,
authorization, password-reset completion, session rotation/revocation, reuse
detection, logout, and rate-limit violations emit structured event names
without passwords, tokens, cookies, CSRF values, or secrets. Changes of the
course content in the admin panel are logged as `admin_content_changed` with the
administrator who made them.

Compromised-password screening uses the Pwned Passwords k-anonymity range API.
The backend SHA-1 hashes the password locally and sends only the first five
hexadecimal characters of the hash. The raw password and full hash are never
sent to or logged by the provider integration.

If the provider is unavailable, times out, returns an error status, or returns
malformed data, registration fails closed with HTTP 503. Password registration
is not silently accepted when the configured security check cannot complete.
The common-password list remains an additional local policy check.

## 16. Remaining Decisions

The following items remain environment-, product- or deployment-specific:

| Decision | Status |
|---|---|
| Argon2id cost parameters | Tune for production hardware |
| JWT issuer and audience values | Set per environment |
| Production cookie domain and exact path | Set during deployment |
| Production frontend origin allowlist | Set during deployment |
| Resend domain verification and DNS records | Set during deployment |
| Exact MIME types and email templates | Define during implementation |
| Exact rate-limit thresholds | Review against production usage |
| Password-change re-authentication UX | Define during implementation |

## 17. Related Documents

- `SYSTEM_ARCHITECTURE.md`
- `BACKEND_ARCHITECTURE.md`
- `DOMAIN_AND_DATABASE.md`
- `API_DESIGN.md`
- `INFRASTRUCTURE_AND_DEVOPS.md`
- `README.md`
