# API Design

**Project:** Cubiland  
**Document:** API Design  
**Status:** Defined for MVP  
**Scope:** MVP

## 1. Overview

This document defines the REST API contract between the React frontend and the FastAPI backend.

The API exposes application capabilities, validates requests, enforces authentication and authorization, and returns consistent responses.

### 1.1 API Principles

- REST architectural style.
- JSON request and response formats, except file-upload operations.
- HTTPS in production.
- URL-based API versioning.
- Consistent resource naming and response conventions.
- Centralized error response structure.
- Backend-side validation, ownership checks and authorization.
- Explicit separation of public, authenticated and administrative endpoints.

### 1.2 Base URL

All endpoints use the prefix:

`/api/v1`

Example:

`https://<domain>/api/v1/courses`

The production domain is deployment-specific and is not part of the API contract.

## 2. HTTP Conventions

### 2.1 HTTP Methods

| Method | Purpose |
|---|---|
| GET | Retrieve resources |
| POST | Create a resource or execute an operation |
| PATCH | Partially update a resource |
| PUT | Create or fully replace a resource representation where appropriate |
| DELETE | Delete a resource |

### 2.2 Status Codes

| Status Code | Meaning |
|---|---|
| 200 OK | Request completed successfully |
| 201 Created | Resource created successfully |
| 204 No Content | Request completed successfully without a response body |
| 400 Bad Request | Request cannot be processed |
| 401 Unauthorized | Authentication is missing, invalid or expired |
| 403 Forbidden | Authenticated user lacks permission |
| 404 Not Found | Resource does not exist or is not visible to the caller |
| 409 Conflict | Request conflicts with the current resource state |
| 422 Unprocessable Entity | Request schema or field validation failed |
| 429 Too Many Requests | Rate limit exceeded |
| 503 Service Unavailable | A required security check, the initial email delivery attempt or the payment service is unavailable, or the readiness check failed |
| 500 Internal Server Error | Unexpected server error |

### 2.3 Naming Conventions

- Use lowercase plural nouns for collection paths.
- Use `snake_case` for JSON fields and query parameters.
- Use UUID identifiers in resource paths.
- Use ISO 8601 timestamps in UTC for API date-time values.
- Use explicit action endpoints for state transitions that represent business operations.

Examples:

- `/users/me`
- `/courses`
- `/courses/{course_id}`
- `/solves`
- `/statistics/overview`

## 3. Request and Response Format

### 3.1 Request Format

Requests containing structured data use JSON unless the operation requires file upload.

Example:

```json
{
  "display_name": "CubingUser"
}
```

### 3.2 Resource Responses

Successful resource requests return the resource representation directly.

Example:

```json
{
  "id": "uuid",
  "display_name": "CubingUser",
  "created_at": "2026-11-22T12:00:00Z"
}
```

### 3.3 Collection Responses and Pagination

Paginated collection endpoints use a consistent response structure:

```json
{
  "items": [],
  "pagination": {
    "limit": 20,
    "offset": 0,
    "total": 0
  }
}
```

MVP pagination uses offset-based pagination:

- `limit`: number of items to return; default `20`, maximum `100`, and `1000` for solves.
- `offset`: number of items to skip; default `0`.
- `total`: total number of matching records.

Collection endpoints that return bounded, small nested collections may omit pagination when pagination provides no practical value.

### 3.4 Error Response

All API errors use the following structure:

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "The request contains invalid data.",
    "details": [
      {
        "field": "display_name",
        "message": "Field is required."
      }
    ]
  }
}
```

`details` may be an empty array when no field-level details apply.

Error responses must not expose stack traces, SQL statements, database details, credentials, tokens or other sensitive internal information.

## 4. Authentication

Authentication uses JWT Access Tokens and Refresh Tokens.

### 4.1 Authentication Endpoints

| Method | Endpoint | Description | Access |
|---|---|---|---|
| POST | `/auth/register` | Register an account | Public |
| POST | `/auth/verify-email` | Verify an account using the token from the emailed `{FRONTEND_URL}/verify-email?token=...` link | Public |
| POST | `/auth/resend-verification` | Request another verification email | Public |
| POST | `/auth/password/forgot` | Request a password-reset email | Public |
| POST | `/auth/password/reset` | Set a new password using a single-use reset token | Public |
| POST | `/auth/login` | Authenticate a user | Public |
| POST | `/auth/refresh` | Rotate and refresh authentication tokens | Valid refresh session |
| POST | `/auth/logout` | Revoke the current session | Authenticated session |
| POST | `/auth/logout-all` | Revoke all sessions for the authenticated user | Authenticated session |
| GET | `/auth/sessions` | List where the user is signed in | Authenticated |
| DELETE | `/auth/sessions/{session_id}` | Sign out in one of these places | Authenticated |
| GET | `/auth/account` | Retrieve what the authenticated user signs in with | Authenticated |
| POST | `/auth/password/change` | Change the password | Authenticated |
| POST | `/auth/email/change` | Request a link that confirms a new email address | Authenticated |
| POST | `/auth/account/delete` | Delete the account with everything that belongs to it | Authenticated |
| POST | `/auth/email/confirm` | Use the new address, with the token from the emailed `{FRONTEND_URL}/confirm-email?token=...` link | Public |
| POST | `/auth/google/start` | Get the address of Google's page | Public |
| GET | `/auth/google/callback` | Google leads the browser here | Public |
| GET | `/auth/google/identity` | Retrieve with which Google account the browser has come back | Public |
| POST | `/auth/google/register` | Create an account for that Google account | Public |
| POST | `/auth/google/connect` | Connect that Google account with the user's account | Authenticated |
| POST | `/auth/google/disconnect` | Disconnect the Google account | Authenticated |

### 4.2 Registration and Login

The registration request contains:

- `email`
- `password`
- `username`
- `display_name` (optional, at most 30 characters; may default to the username)

The login request contains:

- `identifier` (email address or username)
- `password`

The emails that follow a request to `/auth` are written in the language of its `Accept-Language` header, or in English if there is no translation. Every request of the website names the language of the page there.

Registration returns the created account's public profile and does not establish an authentication session. Login returns `access_token`, `token_type`, and `expires_in`, and establishes a session using the token transport defined in `AUTHENTICATION_AND_SECURITY.md`.

The verification email links to the frontend at `{FRONTEND_URL}/verify-email?token=<url-encoded-token>`. The frontend extracts the token and submits it to the API; the backend never consumes a token from a `GET` request. Email verification accepts the single-use token in the request body:

```json
{
  "token": "<verification-token>"
}
```

Resending a verification email accepts the account email in the request body.
Resend returns `204 No Content` without disclosing whether the account exists,
is active, is already verified, or whether delivery succeeded. Registration
and resend commit the Outbox record before attempting delivery. If the request
claims the record and its initial provider attempt fails, registration returns
`503 Service Unavailable` while the account and Outbox record remain committed;
resend still returns `204`. A scheduled worker may claim the record first, in
which case the request-side attempt does not wait for the worker and the API
response may precede its delivery outcome. Retryable failures remain pending
for retry; permanent or exhausted failures are marked failed.

Verification returns `204 No Content` on success. Invalid, expired, and
consumed tokens all return `400 Bad Request`.

### 4.3 Account

`GET /auth/account` returns what the user signs in with. The profile that
`GET /users/me` returns contains none of it.

```json
{
  "email": "cuber@example.com",
  "password_changed_at": "2026-12-01T12:00:00Z",
  "pending_email": null,
  "is_admin": false,
  "has_password": true,
  "google_email": null
}
```

`password_changed_at` is `null` until the password is changed for the first
time. `pending_email` is a new address whose link has not been opened yet.
`is_admin` tells the frontend whether to show the way to the admin panel; the
administrative endpoints check the role themselves. `has_password` is `false` for
a user who signs in with Google and has never chosen a password, and
`google_email` is the address of the connected Google account.

`GET /auth/sessions` returns the open sessions, the one used last first. Its
`id` stays the same while the session is refreshed. `browser` and `system` are
`null` when the browser does not say them.

```json
[
  {
    "id": "4b1f0c7e-2d57-4f0e-9a51-0b8f6f1f9a11",
    "browser": "Firefox",
    "system": "Android",
    "last_used_at": "2026-12-26T10:02:00Z",
    "is_current": false
  }
]
```

`last_used_at` is the time of the last refresh, so it can be as old as an access
token lives. `DELETE /auth/sessions/{session_id}` returns `204 No Content`, or
`404 Not Found` when the user has no such open session.

`POST /auth/password/change` accepts `current_password` and `new_password` and
returns `204 No Content`. It ends every session, also the one that sent the
request. `POST /auth/email/change` accepts `new_email` and `password` and
returns `204 No Content`; the old address stays in use until
`POST /auth/email/confirm` receives the `token` of the link.
`POST /auth/account/delete` accepts `password` and returns `204 No Content`.
It ends the user's Premium first. If Stripe does not answer, it returns `503` and
keeps the account. When only the answer was lost, Premium has ended all the same.

A user without a password leaves `password` out of a change of the email and of
the deletion. They have to come from Google with the purpose `CONFIRM` in the ten
minutes before; without that the answer is `400`, as for a wrong password.

| Status | Meaning |
|---|---|
| `400` | The password is wrong, or the token is unknown, expired or already used |
| `409` | Another account uses the new address, or it is the current one |
| `422` | The new password or the new address is not accepted |
| `429` | Too many requests, or too many wrong passwords |
| `503` | A service that is needed cannot be reached; nothing was changed here |

The API must not return password hashes or stored refresh-token hashes.

#### Google

All of these answer `404` while `GET /features` says that `google_sign_in` is off.

`POST /auth/google/start` accepts `purpose` and `return_to`, a path of the website,
and returns the `url` of the page of Google to open. The purpose is `SIGN_IN` (also
for new users), `CONNECT` or `CONFIRM`.

Google leads the browser to `GET /auth/google/callback`, which always answers with
`303` to a page of the website:

| Purpose | What was found | Page |
|---|---|---|
| `SIGN_IN` | A connected account | `return_to`, with the cookies of a session |
| `SIGN_IN` | An account with this address | `/login/google?from={return_to}` |
| `SIGN_IN` | Nothing | `/register/google?from={return_to}` |
| `SIGN_IN` | An error, or the user has cancelled | `/login?from={return_to}&google=failed` or `cancelled` |
| `CONNECT` | A Google account | `return_to?google=connect` |
| `CONFIRM` | A Google account | `return_to?google=confirmed` |
| Both | An error, or the user has cancelled | `return_to?google=failed` or `cancelled` |

Which Google account it was stays in an encrypted cookie for ten minutes.
`GET /auth/google/identity` returns its `email`. `POST /auth/google/register`
accepts `username` and answers like `POST /auth/login`, with `201`.
`POST /auth/google/connect` and `POST /auth/google/disconnect` accept `password`
and return `204`.

| Status | Meaning |
|---|---|
| `400` | The password is wrong |
| `409` | The username is taken, the Google account or the user is connected already, or the user has no password to go on without Google |
| `410` | The browser has not come from Google in the last ten minutes |
| `422` | The username is not accepted |

### 4.3 Refresh and Logout

Refresh uses Refresh Token Rotation. A successful refresh invalidates the presented refresh token and issues a replacement. Reuse of an already rotated token triggers revocation of the associated token family/session chain.

Refresh-token records are persisted in PostgreSQL. Only token hashes are stored.

The exact cookie/header transport and token lifetime values are specified in `AUTHENTICATION_AND_SECURITY.md`.

The authentication endpoints are rate-limited per client IP: registration,
verification email resend, forgot-password and reset-password at 3 requests
per hour each, email verification at 5 requests per hour, login at 5 requests
per minute, and refresh at 10 requests per minute. Other API endpoints use the
default 100 requests per minute limit.
When a limit is exceeded, the API returns `429 Too Many Requests` using the
standard `error` envelope and may include `Retry-After`.

## 5. User Profiles and Settings

The profile endpoints (Section 5.1) and the settings endpoints (Section 5.2)
are implemented.

### 5.1 Profile Endpoints

| Method | Endpoint | Description | Access |
|---|---|---|---|
| GET | `/users/me` | Retrieve the authenticated user's profile | Authenticated |
| PATCH | `/users/me` | Update the authenticated user's profile | Authenticated |
| PUT | `/users/me/avatar` | Replace the profile picture | Authenticated |
| DELETE | `/users/me/avatar` | Remove the profile picture | Authenticated |

These endpoints act only on the caller's own profile, identified by the access
token; they accept no user or profile id. They use the bearer-token
authentication of other protected endpoints: a missing, invalid or revoked
token returns `401 Unauthorized`, and an inactive or unverified account
returns `403 Forbidden`.

All return the profile representation:

| Field | Type | Description |
|---|---|---|
| `id` | UUID | The account's id: the registration response's `id` and the access token's subject |
| `username` | String | Normalized (trimmed, lowercase) username |
| `display_name` | String | Display name |
| `avatar_media_id` | UUID or null | The profile picture, at `/media/{avatar_media_id}` |
| `is_avatar_editable` | Boolean | Whether this server can store pictures |
| `bio` | String or null | Free-text bio |
| `is_public` | Boolean | Whether the user lets everyone see the profile |
| `is_hidden` | Boolean | Whether an administrator keeps others from seeing it all the same |
| `created_at` | Date-time | When the profile was created |
| `updated_at` | Date-time | When the profile last changed |

`PATCH /users/me` is a partial update: only the fields present in the request
body change, and omitted fields keep their stored values. An empty object
changes nothing. Example:

```json
{
  "display_name": "CubingUser",
  "bio": null
}
```

| Field | Rules |
|---|---|
| `username` | 3–30 ASCII letters, digits or underscores after trimming; stored lowercase; unique; `null` is rejected |
| `display_name` | 1–30 characters; `null` is rejected |
| `bio` | Up to 500 characters; `null` clears the bio |
| `is_public` | `true` or `false`; `null` is rejected |

Text fields must not contain NUL characters. Any other field, including
`email`, `avatar_media_id` and `is_hidden`, is rejected rather than ignored. Changing the
username also changes the identifier accepted by username login. An update
that changes no value leaves `updated_at` unchanged.

| Status | When |
|---|---|
| `200 OK` | The current or updated profile is returned |
| `401 Unauthorized` | Authentication is missing or invalid |
| `403 Forbidden` | The account is inactive or unverified |
| `404 Not Found` | The account has no profile |
| `409 Conflict` | The requested username belongs to another profile |
| `422 Unprocessable Entity` | The body fails validation; `details` names the field where it is known |

Email changes, if supported later, must use a separate verified account-security flow rather than an ordinary profile update.

### 5.2 Settings Endpoints

| Method | Endpoint | Description | Access |
|---|---|---|---|
| GET | `/users/me/settings` | Retrieve the user's settings | Authenticated |
| PATCH | `/users/me/settings` | Update the user's settings | Authenticated |

Both endpoints return `200 OK` with all settings of the authenticated user. `PATCH` accepts any subset of them and leaves the others unchanged. A user who has not changed any setting gets the defaults.

The API only stores the settings; the frontend applies them. A change to the timer takes effect with the next solve, never during one.

| Field | Values | Default | Effect |
|---|---|---|---|
| `inspection` | `OFF`, `15S`, `17S` | `OFF` | Time to inspect the cube before a solve. `15S` follows the WCA rules; `17S` is for practice and never gives a penalty |
| `inspection_alerts` | boolean | `true` | Alerts after 8 and 12 seconds of inspection |
| `inspection_countdown` | boolean | `true` | Shows the seconds that are left of the inspection |
| `time_penalties` | `INSPECTION_AND_MANUAL`, `MANUAL` | `INSPECTION_AND_MANUAL` | With `INSPECTION_AND_MANUAL`, a solve started more than 15 seconds after a `15S` inspection began gets +2, and one started more than 17 seconds after it gets DNF. The user can still correct the penalty. With `MANUAL`, only the user sets penalties |
| `hold_duration_ms` | `0`, `300`, `550` | `300` | How long the timer must be held before releasing it starts a solve |
| `stop_trigger` | `ANY_KEY`, `SPACE` | `ANY_KEY` | `ANY_KEY`: any key, a touch or a click stops the timer. `SPACE`: only the spacebar or a touch does |
| `timed_steps` | `OFF`, `CROSS_F2L_LL`, `CROSS_F2L_OLL_PLL` | `OFF` | Divides a solve into 3 or 4 steps. Then each press ends a step, and only that of the last step stops the timer |
| `time_precision` | `SECONDS`, `CENTISECONDS`, `MILLISECONDS` | `CENTISECONDS` | The smallest unit shown. Times are measured and stored in milliseconds regardless |
| `auto_save_solves` | boolean | `true` | Saves every solve when it ends. If it is off, a solve is saved only on request |
| `theme` | `DEVICE`, `LIGHT`, `DARK` | `DEVICE` | Whether the sheets of the pages are light or dark. `DEVICE` follows the device or the browser |
| `language` | `en` | `null` | The language of the website and of the reminders. `null` means that the user has not chosen one yet |
| `starting_point` | `CANNOT_SOLVE`, `ONE_MINUTE`, `THIRTY_SECONDS`, `TWENTY_SECONDS`, `TWELVE_SECONDS`, `SKIPPED` | `null` | How fast the user solves a cube, asked once after signing up. It decides what the app shows first. `null` means that the user has not been asked yet; it cannot be sent |

The three settings after `inspection` have an effect only while inspection is on. The defaults are how the timer works for visitors, who have no settings.

| Status | When |
|---|---|
| `200 OK` | The current or updated settings are returned |
| `401 Unauthorized` | Authentication is missing or invalid |
| `403 Forbidden` | The account is inactive or unverified |
| `422 Unprocessable Entity` | A value is not allowed, `null`, or belongs to an unknown setting; `details` names the field, and nothing is changed |

Updates of the same user's settings sent at the same time are applied one after the other, so none loses the changes of another.

The backend validates allowed values. The frontend must not be treated as the source of truth for validation.

### 5.3 Data Download

| Method | Endpoint | Description | Access |
|---|---|---|---|
| GET | `/users/me/data` | Download everything that is kept about the user | Authenticated |

The answer is one JSON object, sent as the attachment `cubiland-data.json`. `exported_at` is the time of the download. Every other member is a list of records, also where there is only one: `account`, `google_accounts`, `email_changes`, `sign_ins`, `profile`, `settings`, `lessons`, `solve_sessions`, `solves`, `algorithm_attempts`, `algorithm_marks`, `chosen_algorithms`, `drill_results`, `achievements`, `goals`, `challenges`, `competitions`, `coins`, `look`, `premium`, `lesson_reminder`, `friends`, `messages`, and `reports`.

All lists describe the same moment. Hashes of passwords and tokens are left out, and so are the emails that were sent to the user. The answer is sent while it is read from the database, so a failure in the middle ends it early and the JSON is then not complete.

### 5.4 Errors in the Browser

| Method | Endpoint | Description | Access |
|---|---|---|---|
| POST | `/client-errors` | Report an unexpected error of the frontend | Public |

The body holds `message` (up to 500 characters), `stack` (optional, up to 8000) and `page`, the path without its query. The answer is `204`. The error is written to the log. One address can send 10 reports per minute.

### 5.5 Page Views

| Method | Endpoint | Description | Access |
|---|---|---|---|
| POST | `/page-views` | Count an opened page | Public |

The body holds `page`, a path without its query, and optionally `referrer`, the host of the site that led to the first page. The answer is `204` and sets no cookie. One address can send 60 views per minute. What is kept is described in `INFRASTRUCTURE_AND_DEVOPS.md`, section 12.4.

## 6. Learning API

The Learning API exposes published courses, sections, lessons and the authenticated user's learning progress.

### 6.1 Course and Section Endpoints

| Method | Endpoint | Description | Access |
|---|---|---|---|
| GET | `/courses` | List published courses | Public |
| GET | `/courses/{course_id}` | Retrieve a published course | Public |
| GET | `/courses/{course_id}/sections` | List sections of a published course | Public |
| GET | `/sections/{section_id}/lessons` | List published lessons in a section | Public |

Public learning endpoints return only content with a `PUBLISHED` status. Draft and archived content is not exposed through these endpoints.

A lesson is available only when both the lesson and its parent course are published. A section is available only while it contains an available lesson. Content that is missing or not available returns `404 Not Found` in both cases.

`GET /courses` is paginated (Section 3.3) and ordered by `position`. A course contains `id`, `title`, `description`, `puzzle`, `skill_level` (`BEGINNER`, `INTERMEDIATE` or `ADVANCED`), `position`, `lesson_count` (published lessons only), `published_at` and `needs_premium`. In the list it also contains its `sections`, as the next endpoint returns them, so that a page with all courses needs one request instead of one for each course.

`GET /courses/{course_id}/sections` returns `{"items": [...]}` without pagination. A section contains `id`, `course_id`, `title`, `description` (nullable), `position` and `lessons`, a summary (`id`, `title`, `position`, `objective`) of each published lesson in order. `GET /sections/{section_id}/lessons` returns the same summaries as `{"items": [...]}`.

`position` defines the order only. Unpublished lessons leave gaps, so clients number lessons by their place in the list.

`needs_premium` says that the lessons of the course open only with [Premium](#16-premium-api). It has no effect while Premium is switched off.

### 6.2 Lesson Endpoints

| Method | Endpoint | Description | Access |
|---|---|---|---|
| GET | `/lessons/{lesson_id}` | Retrieve published lesson content | Public, or with Premium |
| GET | `/lessons/{lesson_id}/video` | Retrieve the script of a lesson's video | Public, or with Premium |
| GET | `/lessons/{lesson_id}/progress` | Retrieve the user's progress in a lesson | Authenticated |
| PUT | `/lessons/{lesson_id}/progress` | Record that the user opened a lesson | Authenticated |
| POST | `/lessons/{lesson_id}/complete` | Explicitly mark a lesson as completed | Authenticated |

`GET /lessons/{lesson_id}` returns `id`, `course_id`, `section_id`, `title`, `position`, `published_at` and `content`:

```json
{
  "version": 1,
  "objective": "Build a white cross on one face.",
  "blocks": [
    { "type": "heading", "text": "Send the edges down" },
    { "type": "moves", "notation": "F2", "description": "Front face, half turn." }
  ]
}
```

| Block `type` | Fields |
|---|---|
| `heading`, `paragraph` | `text` |
| `practice` | `text`, `needs_scramble` (`false` if the exercise begins with a solved cube) |
| `list` | `style` (`ordered` or `unordered`), `items` |
| `moves` | `notation`, `description` |
| `image` | `src` (static path below `/lessons/`), `alt`, `caption` (nullable) |

Texts are plain text. New block types may be added within version 1.

The web app opens lessons only for signed-in users and invites visitors to create an account. This is a product choice in the interface (DEC-020), not access control: the lesson content itself is public, unless its course needs Premium.

The progress endpoints return the user's progress in the lesson:

```json
{
  "lesson_id": "a3d1c1de-95a7-4f0b-8a53-0c1f0d0e6b2a",
  "status": "COMPLETED",
  "started_at": "2026-12-23T12:10:00Z",
  "completed_at": "2026-12-23T12:30:00Z",
  "is_locked": false
}
```

| `status` | Meaning |
|---|---|
| `NOT_STARTED` | The user has not opened the lesson |
| `IN_PROGRESS` | The user has opened the lesson |
| `COMPLETED` | The user has completed the lesson |

- PUT and POST take no request body and return 200 with the stored progress.
- Both can be repeated safely, also at the same time. A user has at most one progress record per lesson.
- Progress only moves forward. Opening or completing a completed lesson changes nothing, so `completed_at` stays the time of the first completion. It is null in the other states.
- `started_at` is the time the lesson was first opened, or completed if it was never opened. It is null for `NOT_STARTED`.
- Lessons are completed one by one, in the order of the course (BR-LRN-004). A lesson is locked until every lesson before it is completed, and `is_locked` says so. PUT and POST return 409 for a locked lesson and store nothing.
- A completed lesson is never locked, also when a new lesson is added before it.
- The lesson whose turn it is can be completed without an earlier PUT request.
- The lock concerns progress only. The content of a locked lesson is as public as that of any other lesson.
- While Premium is switched on, GET of the content, PUT and POST return 403 for a course that needs it to those who do not have it, visitors included. The stored progress can always be read.
- A lesson that is missing or not available returns 404.

Progress belongs to the authenticated user, who is known from the access token alone. A client cannot read or modify another user's progress.

`GET /lessons/{lesson_id}/video` returns what the website plays on its cube. There is no video file:

```json
{
  "lesson_id": "41ba4854-44e2-440a-b5db-9630f0dd4a8f",
  "title": "First-layer corners",
  "parts": [
    {
      "title": "Insert the corner",
      "scenes": [
        { "type": "paragraph", "text": "Look at the corner above its place." },
        { "type": "moves", "notation": "R U R' U'", "description": "Repeat these four moves." }
      ]
    }
  ]
}
```

- Each heading of the lesson begins a part. What stands before the first one is the part `Start`, and an exercise is the part `Practice`.
- A scene is a `paragraph`, `moves` or an `image`, with the same fields as in the content. A paragraph is one caption: longer texts are cut between their sentences at about 160 characters. The items of a list and the text of an exercise are paragraphs, too.
- The client decides how long a scene takes.
- A lesson without moves has no video and returns 404.
- While Premium is on, the videos of all lessons return 403 without it, also for visitors.

### 6.3 Course Progress

| Method | Endpoint | Description | Access |
|---|---|---|---|
| GET | `/courses/{course_id}/progress` | Retrieve the user's progress in a course | Authenticated |
| GET | `/learning/progress` | Retrieve the user's progress in every course | Authenticated |

Course progress is derived from the progress records of lessons belonging to the course. It is not independently editable through the API.

```json
{
  "course_id": "0b9c1a52-6a0e-4f0e-9a53-0f4b7c1d2e3f",
  "lesson_count": 3,
  "completed_lesson_count": 1,
  "next_lesson_id": "5d0c7e0a-3f0b-4c43-8a3e-2f8a1f0f6b11",
  "lessons": [
    { "lesson_id": "a3d1c1de-95a7-4f0b-8a53-0c1f0d0e6b2a", "status": "COMPLETED", "started_at": "2026-12-23T12:10:00Z", "completed_at": "2026-12-23T12:30:00Z", "is_locked": false },
    { "lesson_id": "5d0c7e0a-3f0b-4c43-8a3e-2f8a1f0f6b11", "status": "IN_PROGRESS", "started_at": "2026-12-23T12:31:00Z", "completed_at": null, "is_locked": false },
    { "lesson_id": "c4b7a5f2-1d3e-4c6b-9f20-7e8d9a0b1c2d", "status": "NOT_STARTED", "started_at": null, "completed_at": null, "is_locked": true }
  ]
}
```

- `lessons` contains every published lesson in the order of the course, also those the user has not opened.
- `next_lesson_id` is the lesson to continue with: the first one that is not completed. It is null when there is none left. The lessons after it are locked, unless they are already completed.
- Only published lessons count. Progress in an archived lesson is kept, and counts again if the lesson returns.
- `GET /learning/progress` returns the same for all courses as `{"items": [...]}`, in the order of `GET /courses`. Courses without a published lesson are left out.

### 6.4 Learning Streak

| Method | Endpoint | Description | Access |
|---|---|---|---|
| GET | `/learning/streak` | Retrieve on how many days in a row the user has been learning | Authenticated |

```json
{ "day_count": 2, "includes_today": false }
```

- The rule is BR-LRN-007 in `../02-requirements/BUSINESS_RULES.md`. The streak is derived from `started_at` and `completed_at` of the user's lesson progress on every request.
- `time_zone` is required, because it decides when a day begins. It is an IANA name, such as `Europe/London`, which browsers know as `Intl.DateTimeFormat().resolvedOptions().timeZone`. Renamed zones, such as `Asia/Calcutta`, are accepted. An unknown name is answered with 422.
- `includes_today` is false if the last day of the streak was yesterday. The streak then ends unless the user continues it today.
- Without a streak, `day_count` is 0.

### 6.5 Lesson Reminders

| Method | Endpoint | Description | Access |
|---|---|---|---|
| GET | `/learning/reminder` | Retrieve when the user is reminded | Authenticated |
| PUT | `/learning/reminder` | Turn the reminders on, or change when they come | Authenticated |
| DELETE | `/learning/reminder` | Turn the reminders off | Authenticated |
| POST | `/learning/reminder/stop` | Turn them off with the code from an email | Public |

`GET` and `PUT` return the reminders, or `{"reminder": null}` while they are off:

```json
{ "reminder": { "weekdays": [1, 3, 5], "time": "18:00", "time_zone": "Europe/Warsaw" } }
```

- `PUT` accepts the object inside `reminder`. `weekdays` has at least one day, from 1 for Monday to 7 for Sunday. `time` has no seconds and is that of `time_zone`, an IANA name.
- The rules are BR-CNT-003 to BR-CNT-005 in `../02-requirements/BUSINESS_RULES.md`.
- `POST /learning/reminder/stop` has the code as the parameter `code`, because mail programs call this address themselves when a user unsubscribes there (RFC 8058). It returns `204`, or `404` if the reminders with this code are off already. The code stays the same until the reminders are turned off.

## 7. Timer and Solve Records API

The timer runs on the frontend. The backend stores completed solves and provides solve history and statistics inputs.

### 7.1 Solve Endpoints

| Method | Endpoint | Description | Access |
|---|---|---|---|
| POST | `/solves` | Save a completed solve | Authenticated |
| POST | `/solves/import` | Add solves from another timer | Authenticated |
| GET | `/solves` | Retrieve the user's solve history | Authenticated |
| GET | `/solves/{solve_id}` | Retrieve a specific solve | Owner |
| PATCH | `/solves/{solve_id}` | Correct the penalty of a solve, or write notes on it | Owner |
| DELETE | `/solves/{solve_id}` | Delete an existing solve | Owner |

All solve operations enforce ownership on the backend. Data of another user is never shown:

- Reading, changing or deleting a solve or session of another user is answered with 404, like a missing one.
- Saving or importing a solve in another user's session is answered with 422, and with the `id` of another user's solve with 409 (see Section 7.2).
- Filtering the history by another user's session returns an empty list.

### 7.2 Create Solve Request

The solve duration is represented as an integer number of milliseconds in `duration_ms`.

Example:

```json
{
  "id": "0b9c1a52-6a0e-4f0e-9a53-0f4b7c1d2e3f",
  "session_id": "5d0c7e0a-3f0b-4c43-8a3e-2f8a1f0f6b11",
  "duration_ms": 12500,
  "penalty": "NONE",
  "scramble": "R U R' U'",
  "solved_at": "2026-11-22T12:30:00Z"
}
```

Fields:

| Field | Type | Required | Description |
|---|---|---|---|
| `id` | UUID v4 | No | Chosen by the client so that it can repeat the request safely; generated by the server if omitted |
| `session_id` | UUID | No | Solve session; defaults to the user's oldest session |
| `duration_ms` | Integer | Yes | Raw measured solve duration in milliseconds, at most 24 hours |
| `step_ends_ms` | Array of integers or null | No | When each step of the solve ended, counted from its start: 1 to 9 values, each at least as large as the one before. The last step ends with the solve and is left out, so a solve with four steps has three values |
| `penalty` | Enum | No | `NONE`, `PLUS_TWO` or `DNF`; defaults to `NONE` |
| `scramble` | String or null | No | Scramble used for the solve, generated by the frontend with cubing.js; 1 to 500 characters |
| `note` | String or null | No | What the user has written about the solve; 1 to 1,000 characters |
| `reconstruction` | String or null | No | The moves of the solution; 1 to 2,000 characters. The API keeps it as text; the frontend reads one step in each line, with its name behind `//` |
| `solved_at` | Date-time | Yes | Time when the solve was completed |

The raw measured duration is preserved independently of the penalty. The API must not overwrite `duration_ms` with a penalty-adjusted value.

The effective time used for display or statistics is derived from `duration_ms` and `penalty` according to section 6.1 of `../02-requirements/BUSINESS_RULES.md`. A `DNF` remains represented as a penalty value, not as a fabricated duration.

The database stores duration as a `BIGINT`. API validation rejects negative durations, invalid enum values and unknown fields.

Spaces around a scramble, a note, a reconstruction or a session name are removed before its length is checked, so a value of only spaces is rejected. The response contains the stored value.

The response is 201 with the stored solve: the fields above plus `created_at` and `updated_at`. Times are returned in UTC.

**Repeating a save.** A client that got no answer cannot know whether its solve was saved. It repeats the request with the same `id`. If the solve is already stored, the answer is 200 with the stored solve, and nothing is changed. An `id` that belongs to another user's solve is answered with 409.

A `session_id` the user does not have, for example because the session was deleted in another tab, is answered with 422 and a detail for `session_id`. The client can then save the solve in another session.

`PATCH /solves/{solve_id}` takes `penalty`, `note` and `reconstruction`, and changes only what is sent. With `null` a note or a reconstruction is removed. The measured time, its steps, the scramble, the date and the session cannot be changed.

#### Import

`POST /solves/import` takes a `session_id` and 1 to 1,000 `solves`, each with `duration_ms`, `solved_at` and optionally `step_ends_ms`, `penalty`, `scramble` and `note`. All of them are saved, or none if one is invalid. A longer history comes in several requests.

The answer is `{"added": 998}`. Solves that the user already has are left out: those with the same time, the same scramble and the same second, in any session for the same cube. So a file can be imported again after a failure, or when it has more solves than before. The penalty, the steps and the note do not count: some may have been changed on one side, and others were not always in the file.

### 7.3 Solve History

`GET /solves` supports:

- `limit`
- `offset`
- `session_id`
- `puzzle`
- `from`
- `to`
- `sort_by`
- `sort_order`

For MVP:

- Default ordering is `solved_at` descending.
- `sort_by` supports `solved_at` and `duration_ms`. `duration_ms` is the measured time, so penalties do not affect the order.
- `sort_order` supports `asc` and `desc`.
- `from` and `to` are inclusive ISO 8601 date-time boundaries.
- To count the solves of today, a client sends its local day as `from` and `to` with `limit=1` and reads `pagination.total`. The API does not know the time zone of the user. `to` is one millisecond before the next local midnight, which is not always 24 hours after the last one, because the clocks change. Without `to`, solves from a device whose clock is ahead could count too early.
- `puzzle` is `CUBE_2`, `CUBE_3` or `CUBE_4` and limits the list to the sessions with this cube. Without it the list has the solves of every cube, for example to count those of today.
- The API validates limits and filter values.
- `limit` is at most 1,000 here. The export of the solves reads all of them, and the browser writes the file.

### 7.4 Solve Sessions

A solve session is a named group of solves with one cube, such as "One-handed". Every solve belongs to exactly one session of its user.

| Method | Endpoint | Description | Access |
|---|---|---|---|
| GET | `/solve-sessions` | List the user's sessions, newest first | Authenticated |
| POST | `/solve-sessions` | Create a session | Authenticated |
| PATCH | `/solve-sessions/{session_id}` | Rename a session, or put it into a folder | Owner |
| DELETE | `/solve-sessions/{session_id}` | Delete a session and all its solves | Owner |
| PATCH | `/solve-session-folders` | Rename or remove a folder | Authenticated |

- A session contains `id`, `name`, `puzzle`, `folder`, `solve_count`, `best_ms`, `last_solved_at`, `created_at` and `updated_at`.
- `solve_count` includes the DNFs. `best_ms` is the fastest time with its penalty, or `null` without a solve that is not a DNF. `last_solved_at` is `null` without solves.
- POST and PATCH take `name`, with 1 to 50 characters. Names do not have to be unique. PATCH also takes `folder`, and changes only what is sent.
- POST also takes `puzzle`, which is `CUBE_2`, `CUBE_3` or `CUBE_4`, and `CUBE_3` if it is left out. PATCH refuses it, because the solves were made with that cube.
- `folder` is a name with 1 to 50 characters, or `null` without a folder. A folder is nothing but this name: it begins with its first session and is gone with its last one.
- `PATCH /solve-session-folders` takes `folder` and `to_folder`, and moves every session of the one into the other. So it renames a folder, or joins it with one that has the new name. With `null` as `to_folder` the sessions are in no folder. It answers 204, or 404 if no session of the user is in the folder.
- The list is paginated like the solve history.
- A user always has a session. If there is none, "Session 1" for the 3×3×3 is created by listing the sessions or by saving a solve without a `session_id`. Such a solve goes into the oldest session for the 3×3×3. That also applies after the last session was deleted.
- The API does not store which session is selected. The client sends the `session_id` with each solve.
- Deleting a session cannot be undone, so clients ask for confirmation first.

## 8. Statistics API

Statistics are calculated from the authenticated user's solve records on every request, so a saved, corrected or deleted solve counts at once. The formulas, the DNF rules, the order of the solves and the rounding are defined in section 6.1 of `../02-requirements/BUSINESS_RULES.md`.

### 8.1 Statistics Endpoints

| Method | Endpoint | Description | Access |
|---|---|---|---|
| GET | `/statistics/overview` | Retrieve the personal best, the mean and the number of solves | Authenticated |
| GET | `/statistics/times` | Retrieve the current and best single and averages, and how many solves took how long | Authenticated |
| GET | `/statistics/times/{metric}/best` | Retrieve the solves of a best single or average | Authenticated |
| GET | `/statistics/trends` | Retrieve the solve times over time | Authenticated |
| GET | `/statistics/steps` | Retrieve how long each step of a solve takes | Authenticated |
| GET | `/statistics/months` | Compare the solves of each month | Authenticated, part of Premium |

They cover every solve of the authenticated user with one cube, or one session. The query parameter `puzzle` names the cube and defaults to `CUBE_3`; `session_id` names the session, and then `puzzle` does not count. Times of different cubes are never put together. A session the user does not have contains no solves, as in the solve history. Three have a limit: `/statistics/times` and `/statistics/times/{metric}/best` cover the newest 50,000 of these solves (see Section 8.3), and `/statistics/steps` the newest 100 with steps (see Section 8.6).

All times are whole milliseconds and include the penalty, except those of the steps. Clients cut off the digits they do not show, as for solves.

### 8.2 Overview

```json
{
  "solve_count": 4,
  "dnf_count": 1,
  "total_ms": 33501,
  "personal_best": {
    "solve_id": "0b9c1a52-6a0e-4f0e-9a53-0f4b7c1d2e3f",
    "time_ms": 10500,
    "solved_at": "2026-12-23T12:01:00Z"
  },
  "mean_ms": 11167
}
```

- `solve_count` includes the DNFs.
- `total_ms` adds up the times of the solves that are not a DNF. With it, a client can add solves that are not saved yet to the mean without a rounding error.
- `personal_best` and `mean_ms` are null if every solve is a DNF or there is none. With `session_id`, `personal_best` is the best solve of that session.

### 8.3 Times

```json
{
  "solve_count": 6,
  "mean_ms": 13600,
  "metrics": [
    {
      "metric": "SINGLE",
      "current": { "is_dnf": true, "time_ms": null },
      "best": {
        "is_dnf": false,
        "time_ms": 10000,
        "session_id": "5f3c2b1a-7d6e-4c5b-8a99-1e2d3c4b5a69",
        "first_solved_at": "2026-12-23T12:00:00Z",
        "last_solved_at": "2026-12-23T12:00:00Z"
      }
    },
    {
      "metric": "MO3",
      "current": { "is_dnf": true, "time_ms": null },
      "best": {
        "is_dnf": false,
        "time_ms": 11000,
        "session_id": "5f3c2b1a-7d6e-4c5b-8a99-1e2d3c4b5a69",
        "first_solved_at": "2026-12-23T12:00:00Z",
        "last_solved_at": "2026-12-23T12:02:00Z"
      }
    },
    {
      "metric": "AO5",
      "current": { "is_dnf": false, "time_ms": 15667 },
      "best": {
        "is_dnf": false,
        "time_ms": 12667,
        "session_id": "5f3c2b1a-7d6e-4c5b-8a99-1e2d3c4b5a69",
        "first_solved_at": "2026-12-23T12:00:00Z",
        "last_solved_at": "2026-12-23T12:04:00Z"
      }
    },
    { "metric": "AO12", "current": null, "best": null },
    { "metric": "AO25", "current": null, "best": null },
    { "metric": "AO50", "current": null, "best": null },
    { "metric": "AO100", "current": null, "best": null }
  ],
  "distribution": {
    "step_ms": 2000,
    "ranges": [
      { "from_ms": 10000, "to_ms": 12000, "solve_count": 2 },
      { "from_ms": 12000, "to_ms": 14000, "solve_count": 1 },
      { "from_ms": 14000, "to_ms": 16000, "solve_count": 1 },
      { "from_ms": 16000, "to_ms": 18000, "solve_count": 0 },
      { "from_ms": 18000, "to_ms": 20000, "solve_count": 0 },
      { "from_ms": 20000, "to_ms": 22000, "solve_count": 1 }
    ]
  }
}
```

- `metrics` always contains `SINGLE`, `MO3`, `AO5`, `AO12`, `AO25`, `AO50` and `AO100`, in this order.
- An average never mixes sessions. Without `session_id`, `best` is the best of any session, and `current` belongs to the session with the newest solve.
- `current` and `best` are null while there are too few solves. A DNF is a value, with `is_dnf` true and no time.
- `session_id`, `first_solved_at` and `last_solved_at` of a `best` tell which solves it consists of. Section 8.4 returns the solves themselves.
- `distribution` counts the solves by their time, without the DNFs. The ranges have the same size (`step_ms`), start at round times and leave no gap; `from_ms` belongs to a range, `to_ms` does not. It is null without a time.
- There are at most 10 ranges. So that a few very slow solves do not make them useless, the slowest 5 % do not count for their size. If those need more ranges, the last one holds every slower solve, and its `to_ms` is null.
- To limit the work of a request, the statistics cover at most the newest 50,000 solves. `solve_count` is the number they cover.

### 8.4 Solves of a Best Result

`GET /statistics/times/AO5/best` returns the solves that the best Ao5 of Section 8.3 consists of. `metric` is one of the names listed there.

```json
{
  "metric": "AO5",
  "result": { "is_dnf": false, "time_ms": 12667 },
  "solves": [
    {
      "id": "0b9c1a52-6a0e-4f0e-9a53-0f4b7c1d2e3f",
      "session_id": "5f3c2b1a-7d6e-4c5b-8a99-1e2d3c4b5a69",
      "duration_ms": 10000,
      "penalty": "NONE",
      "scramble": "D2 F2 U' L2 F2 U B2 R2 D' F2 U2 L' B D' F' R2 U' R D F",
      "solved_at": "2026-12-23T12:00:00Z",
      "is_left_out": true
    }
  ]
}
```

- `solves` has as many solves as the average needs, all of one session and oldest first. The example shows only the first.
- `duration_ms` is the measured time. The penalty is not added, as for solves.
- `is_left_out` marks the fastest and slowest solves, which the average leaves out.
- Of equally good averages, the newest one of the session with the newest solve is returned.
- With too few solves, `result` is null and `solves` is empty.

### 8.5 Trends

```json
{
  "points": [
    {
      "first_solved_at": "2026-12-23T12:00:00Z",
      "last_solved_at": "2026-12-23T12:02:00Z",
      "solve_count": 3,
      "dnf_count": 1,
      "mean_ms": 11001,
      "best_ms": 10000,
      "mo3": { "is_dnf": true, "time_ms": null },
      "ao5": null,
      "ao12": null,
      "ao25": null,
      "ao50": null,
      "ao100": null
    }
  ]
}
```

- `points` covers the whole history, oldest first, with at most 100 points.
- Up to 100 solves have a point each. In a longer history, a point stands for several consecutive solves: always the same number, except that the last point can have fewer.
- `mean_ms` and `best_ms` leave out DNFs. Both are null if every solve of the point is a DNF.
- `mo3` to `ao100` are the averages that end with the last solve of the point, in the session of that solve. Each has the same form as `current` in Section 8.3, and is null while that session has too few solves.

### 8.6 Steps

```json
{
  "solve_count": 2,
  "steps": [
    { "mean_ms": 2501, "best_ms": 2000 },
    { "mean_ms": 6500, "best_ms": 5999 },
    { "mean_ms": 3250, "best_ms": 3000 }
  ]
}
```

- It covers the solves that have `step_ends_ms`: the newest one, and those before it with the same number of steps, up to 100. DNFs are left out.
- `steps` is in the order of the solve, and empty without such a solve. A penalty belongs to no step and is not in these times.

### 8.7 Months

`GET /statistics/months?time_zone=Europe/London`

```json
{
  "months": [
    { "month": "2026-12", "solve_count": 87, "dnf_count": 2, "mean_ms": 21340, "best_ms": 17020 },
    { "month": "2026-10", "solve_count": 104, "dnf_count": 0, "mean_ms": 22310, "best_ms": 18450 }
  ]
}
```

- `time_zone` is required. It is the IANA name of the user's time zone, which decides when a month begins.
- `months` has the newest month first. A month without solves is missing. It goes back ten years.
- `mean_ms` and `best_ms` leave out DNFs. Both are null if every solve of the month is a DNF.
- Once Premium is switched on, users without it get `403 Forbidden`.

## 9. Practice API

The drills run on the frontend, like the timer. The backend stores what came out of each finished drill, so that the list of drills can show the last result.

### 9.1 Practice Endpoints

| Method | Endpoint | Description | Access |
|---|---|---|---|
| POST | `/practice/results` | Save the result of a finished drill | Authenticated |
| GET | `/practice/results/latest` | Newest result of each drill the user has finished | Authenticated |

### 9.2 Save a Drill Result

Example:

```json
{
  "id": "0b9c1a52-6a0e-4f0e-9a53-0f4b7c1d2e3f",
  "drill": "ONE_ALGORITHM",
  "case_id": "pll-t",
  "attempt_count": 10,
  "average_ms": 3340,
  "finished_at": "2026-12-25T12:30:00Z"
}
```

A result has exactly the values that its drill measures:

| `drill` | One attempt is | `case_id` | `success_count` | `average_ms` |
|---|---|---|---|---|
| `NAME_THE_CASE` | A question | No | Right answers | Mean time of an answer |
| `ONE_ALGORITHM` | A repetition | The practised case | No | Mean time of a repetition |
| `SLOWEST_CASES` | A repetition | No | No | Mean time of a repetition |
| `WHITE_CROSS` | A cross | No | Crosses built in one go | No |
| `SLOW_SOLVE` | A solve | No | Solves without stopping | Mean time of a solve |

- `id` is a UUID v4 chosen by the client. `attempt_count` is 1 to 100, `success_count` is at most `attempt_count`, and `average_ms` is at most 24 hours. `finished_at` is the time when the drill ended.
- `case_id` is the set and the name of a case in lower case, such as `pll-t`, `oll-27` or `f2l-4`. Only its form is checked, because the cases are content of the frontend.
- A missing value, or one that the drill does not measure, is answered with 422 and a detail for `drill`.
- The response is 201 with the stored result: the fields above plus `created_at`. As with solves, repeating a request with the same `id` is answered with 200 and the stored result, and an `id` that belongs to another user's result with 409.
- Results cannot be changed or deleted. They are deleted with the account.
- A drill that was stopped early has no result, so clients do not send it.

### 9.3 Latest Results

`GET /practice/results/latest` returns `items` with at most one result per drill, the one with the latest `finished_at`. A drill the user has not finished yet is missing from the list.

## 10. Algorithms API

The cases of the first two layers and of the last one, with their moves and pictures, are content of the frontend. The backend stores how long a user took to do the moves of a case, so that the lists can show the best time and the page of a case the last attempts. It also stores which cases the user is learning or has learned.

### 10.1 Algorithm Endpoints

| Method | Endpoint | Description | Access |
|---|---|---|---|
| POST | `/algorithms/{case_id}/attempts` | Save an attempt at a case | Authenticated |
| GET | `/algorithms/{case_id}/attempts` | Newest attempts at a case, with the best time | Authenticated |
| GET | `/algorithms/best-times` | Best time of every case the user has tried | Authenticated |
| GET | `/algorithms/slowest` | Cases that take the user longest | Authenticated |
| GET | `/algorithms/marks` | Cases that the user marked as learning or learned | Authenticated |
| PUT | `/algorithms/{case_id}/mark` | Mark a case | Authenticated |
| DELETE | `/algorithms/{case_id}/mark` | Take the mark away | Authenticated |
| GET | `/algorithms/choices` | Algorithms that the user chose in place of the usual ones | Authenticated |
| PUT | `/algorithms/{case_id}/choice` | Choose an algorithm for a case | Authenticated |
| DELETE | `/algorithms/{case_id}/choice` | Go back to the usual algorithm | Authenticated |

`case_id` is the set and the name of a case in lower case, such as `pll-t`, `oll-27` or `f2l-4`. There are 21 cases of PLL, 57 of OLL and 41 of F2L; any other `case_id` is answered with 404.

### 10.2 Save an Attempt

Example:

```json
{
  "id": "0b9c1a52-6a0e-4f0e-9a53-0f4b7c1d2e3f",
  "duration_ms": 3340,
  "performed_at": "2026-12-25T12:30:00Z"
}
```

- `id` is a UUID v4 chosen by the client. `duration_ms` is 0 to 24 hours. `performed_at` is the time when the attempt ended.
- The response is 201 with the stored attempt: the fields above plus `case_id` and `created_at`. As with solves, repeating a request with the same `id` is answered with 200 and the stored attempt. An `id` that belongs to an attempt at another case or of another user is answered with 409.
- Attempts cannot be changed or deleted. They are deleted with the account.

### 10.3 Attempts at a Case

`GET /algorithms/{case_id}/attempts` returns the attempts with the latest `performed_at`, newest first. `limit` is 1 to 100 and 12 by default.

```json
{
  "items": [
    {
      "id": "0b9c1a52-6a0e-4f0e-9a53-0f4b7c1d2e3f",
      "case_id": "pll-t",
      "duration_ms": 3340,
      "performed_at": "2026-12-25T12:30:00Z",
      "created_at": "2026-12-25T12:30:01Z"
    }
  ],
  "attempt_count": 34,
  "best_ms": 2410
}
```

`attempt_count` and `best_ms` cover all attempts at the case, not only those in `items`. Without an attempt they are 0 and `null`.

### 10.4 Best Times

`GET /algorithms/best-times` returns `items` with `case_id`, `best_ms` and `attempt_count` of every case the user has tried, in the order of `case_id`. A case without an attempt is missing from the list.

### 10.5 Slowest Cases

`GET /algorithms/slowest` returns `items` with `case_id` and `average_ms` of up to five cases, slowest first. `average_ms` is the mean time of the newest five attempts at a case (BR-ALG-006), or of all if there are fewer.

### 10.6 Marks

`GET /algorithms/marks` returns `items` with `case_id` and `mark`, which is `LEARNING` or `LEARNED`. A case without a mark is missing from the list.

`PUT /algorithms/{case_id}/mark` with `{"mark": "LEARNING"}` sets or changes a mark, and `DELETE` takes it away. Both are answered with 204, also when they change nothing.

### 10.7 Chosen Algorithms

`GET /algorithms/choices` returns `items` with `case_id` and `moves`. A case that the user solves with its usual algorithm is missing from the list.

`PUT /algorithms/{case_id}/choice` with `{"moves": "R2 U R2 U' R2 U' D R2 U' R2 U R2 D'"}` chooses an algorithm, and `DELETE` goes back to the usual one. Both are answered with 204, also when they change nothing. `moves` has at most 120 characters, with one space between two moves. The API does not check whether they solve the case, because the algorithms are content of the frontend. The frontend ignores moves that it does not offer.

## 11. Progression API

Achievements, the stars they are worth, the level that follows from the stars, and the goals of a user. The rules are in `../02-requirements/BUSINESS_RULES.md`, sections 7 and 9. The endpoints require authentication and answer for the current user.

### 11.1 Achievements

`GET /progression/achievements`

```json
{
  "stars": 40,
  "level": 1,
  "levels": [
    { "level": 1, "starts_at": 0, "stars_per_sticker": 5 },
    { "level": 2, "starts_at": 45, "stars_per_sticker": 10 }
  ],
  "items": [
    {
      "achievement": "FIRST_SOLVE",
      "stars": 10,
      "earned_at": "2026-12-01T18:04:12Z",
      "unit": "SOLVES",
      "current": 87,
      "target": 1
    },
    {
      "achievement": "SUB_30",
      "stars": 50,
      "earned_at": null,
      "unit": "MILLISECONDS",
      "current": 58410,
      "target": 30000
    }
  ]
}
```

- `items` has every achievement in a fixed order, the easiest first. `earned_at` is `null` while the user does not have it.
- `unit` is `SOLVES`, `LESSONS`, `ANSWERS`, `CASES` or `MILLISECONDS`, and says what `current` and `target` count. The target of `MILLISECONDS` has to be beaten; that of the others has to be reached. `current` is `null` without any solve that has a time.
- `levels` has all six levels. Each has nine stickers, and `stars_per_sticker` stars place one of them.

There is no endpoint that grants an achievement. The request compares the stored solves, lessons, drills and attempts with the rules, dates each new achievement with the moment it was reached, and stores it once. So the achievements of earlier solves are there as well, and a repeated or simultaneous request changes nothing. A solve that is deleted before the first request after it brings no achievement; one that is deleted later takes none away.

### 11.2 Goals

`GET /progression/goals`

```json
{
  "items": [
    { "kind": "AO12", "target": 20000, "set_at": "2026-12-26T18:04:12Z" },
    { "kind": "SOLVES_A_DAY", "target": 50, "set_at": "2026-12-26T18:04:12Z" }
  ]
}
```

- `kind` is `SINGLE`, `AO5`, `AO12`, `AO100` or `SOLVES_A_DAY`. There is at most one goal of each kind, and they come in this order.
- `target` is the time in milliseconds that a result has to be faster than, up to 86,400,000, or the number of solves, up to 1,000.

`PUT /progression/goals/{kind}` with `{"target": 20000}` sets or changes a goal, and `DELETE` removes it. Both are answered with 204, also when they change nothing. Setting the same target again keeps `set_at`.

The API does not say whether a goal is reached. The client compares it with `GET /statistics/times` and with the number of solves of the local day, which it loads anyway.

### 11.3 Weekly Challenges

| Method | Endpoint | Description | Access |
|---|---|---|---|
| GET | `/progression/challenges` | List the challenges of this week | Public |
| GET | `/progression/challenges/me` | List them with one's own progress | Authenticated |

`GET /progression/challenges/me`

```json
{
  "starts_at": "2026-12-21T00:00:00Z",
  "ends_at": "2026-12-28T00:00:00Z",
  "items": [
    { "kind": "SOLVES", "target": 50, "current": 32, "completed_at": null, "is_locked": false },
    { "kind": "SOLVE_DAYS", "target": 4, "current": 4, "completed_at": "2026-12-24T18:02:11Z", "is_locked": false },
    { "kind": "DRILLS", "target": 5, "current": 0, "completed_at": null, "is_locked": true }
  ],
  "completed_count": 1
}
```

- `kind` is `SOLVES`, `SOLVE_DAYS`, `ALGORITHMS`, `CASES` or `DRILLS`.
- `current` can be more than `target`, and fewer again after a solve was deleted. A completed challenge stays completed.
- `is_locked` is true if the challenge needs Premium, which the user does not have. It does not count then.
- `completed_count` counts the challenges of all weeks.
- Without `/me` the answer has neither `current`, `completed_at`, `is_locked` nor `completed_count`.

## 12. Shop API

Coins, and the looks that they buy. The rules are in `../02-requirements/BUSINESS_RULES.md`, sections 8 and 10. The endpoints require authentication and answer for the current user.

| Method and path | Purpose |
|---|---|
| `GET /shop` | The coins of the user and every item |
| `GET /shop/coins` | Every coin earned and spent, the latest first |
| `GET /shop/look` | The item of each kind that is in use |
| `POST /shop/items/{item}/buy` | Buys an item and answers like `GET /shop` |
| `POST /shop/items/{item}/use` | Puts an item to use and answers like `GET /shop/look` |

`GET /shop`

```json
{
  "coins": 120,
  "items": [
    {
      "item": "MAT_MOSS",
      "kind": "MAT",
      "price": 40,
      "is_on_sale": true,
      "is_owned": true,
      "is_in_use": false,
      "bought_at": "2026-12-14T18:04:12Z"
    }
  ]
}
```

- `items` has every item in a fixed order. `kind` is `DIGITS`, `MAT` or `STICKERS`.
- An item with the price 0 belongs to everyone. `bought_at` is `null` for it and for an item that the user does not have.

`GET /shop/coins`

```json
{
  "coins": 120,
  "items": [
    {
      "source": "ACHIEVEMENT",
      "reference": "SUB_60",
      "amount": 100,
      "balance": 120,
      "happened_at": "2026-12-15T19:14:03Z"
    }
  ]
}
```

- `source` is `ACHIEVEMENT`, `CHALLENGE`, `LESSON` or `PURCHASE`. `reference` is the achievement, the Monday and the kind of the challenge, such as `2026-12-21 DRILLS`, the ID of the lesson, or the item.
- `amount` is negative for a purchase. `balance` is what the user had after it.

`GET /shop/look`

```json
{ "digits": "DIGITS_ROUND", "mat": "MAT_SLATE", "stickers": "STICKERS_CLASSIC" }
```

There is no endpoint that grants coins. The first two endpoints and a purchase compare the stored lessons, achievements and challenges with the coins that were already granted, and add what is missing. Each is rewarded once, also when requests arrive at the same time.

A purchase that is not possible answers `409 Conflict` and deducts nothing: the user already has the item, it is not on sale, or there are too few coins. Purchases of one user wait for each other, so the same coins cannot be spent twice. Using an item that the user does not have answers `409 Conflict` as well, and an unknown item `422 Unprocessable Entity`.

## 13. Admin API

Administrative endpoints manage the course content and show how often the site is visited.

Every administrative endpoint requires authentication and server-side authorization for the `ADMIN` role: without a token it answers `401 Unauthorized`, and to everyone else `403 Forbidden`. Frontend route protection alone is insufficient. `is_admin` of `GET /auth/account` only tells the frontend whether to show the way to the panel.

### 13.1 Course Management

| Method | Endpoint | Description |
|---|---|---|
| GET | `/admin/courses` | List all courses in their order, whatever their status |
| POST | `/admin/courses` | Create a draft after the last course |
| GET | `/admin/courses/{course_id}` | Retrieve a course with its sections and lessons |
| PUT | `/admin/courses/{course_id}` | Replace `title`, `description`, `puzzle`, `skill_level` and `needs_premium` |
| DELETE | `/admin/courses/{course_id}` | Delete a course that was never published, with everything in it |
| POST | `/admin/courses/{course_id}/publish` | Publish a course; `{"with_lessons": true}` publishes its drafts too |
| POST | `/admin/courses/{course_id}/unpublish` | Turn a published or archived course into a draft |
| POST | `/admin/courses/{course_id}/archive` | Archive a course |

A course in an answer has the five fields above and `id`, `status`, `source`, `lesson_count` (without archived lessons), `published_lesson_count`, `is_deletable` and `updated_at`. Every answer about one course also has its `sections`, each with `id`, `title`, `description` and the `id`, `title`, `status`, `is_deletable` and `updated_at` of its `lessons`.

`source` is `FILES` as long as the course is as the import has left it. The first change in the panel makes it `PANEL`, and from then on the import leaves the course alone (see [ADR-0013](decisions/ADR-0013-course-content-import.md)). Saving the same details again is no change.

### 13.2 Section Management

| Method | Endpoint | Description |
|---|---|---|
| POST | `/admin/courses/{course_id}/sections` | Create a section at the end |
| PUT | `/admin/sections/{section_id}` | Replace `title` and `description` |
| DELETE | `/admin/sections/{section_id}` | Delete a section whose lessons were never published, with them |
| PUT | `/admin/courses/{course_id}/sections/order` | Put the sections into the order of `ids` |

Each of them answers with the course. Sections do not have an independent publication status. Their visibility follows the parent course's publication status.

### 13.3 Lesson Management

| Method | Endpoint | Description |
|---|---|---|
| POST | `/admin/sections/{section_id}/lessons` | Create a draft at the end of the section |
| PUT | `/admin/sections/{section_id}/lessons/order` | Put the lessons into the order of `ids` |
| GET | `/admin/lessons/{lesson_id}` | Retrieve a lesson with its content |
| PUT | `/admin/lessons/{lesson_id}` | Replace `title` and `content` |
| DELETE | `/admin/lessons/{lesson_id}` | Delete a lesson that was never published |
| POST | `/admin/lessons/{lesson_id}/publish` | Publish a lesson |
| POST | `/admin/lessons/{lesson_id}/unpublish` | Turn a published or archived lesson into a draft |
| POST | `/admin/lessons/{lesson_id}/archive` | Archive a lesson |

`content` has the form of section 6.2 and is checked by the same rules as the content of the files. A lesson from another section of the course moves here when its id is among the `ids`.

`PUT /admin/lessons/{lesson_id}` also needs `based_on`, the `updated_at` of the text that was edited. When the lesson has changed since, the answer is `409 Conflict`, so that nobody writes over the work of another administrator.

### 13.4 Publication and Deletion Rules

Content uses the statuses `DRAFT`, `PUBLISHED` and `ARCHIVED`. An operation that breaks one of these rules answers `409 Conflict`:

- A lesson can be published only in a published course. Withdrawing a course does not change the status of its lessons.
- A published course always has a published lesson. So the last one cannot be withdrawn, and a course cannot be published without one.
- Only content that was never published can be deleted, because users can have progress in everything else. That is archived instead.
- An order has to name exactly the content that is there, and for lessons also those that move here. This fails when someone else has added or removed some of it.

Archived content is excluded from the public learning endpoints.

Every change is written to the log as `admin_content_changed`, with the action, the id of the content and the id of the administrator.

### 13.5 Visits

`GET /admin/visits?days=30` returns the visits of the last 1 to 366 days, 30 without the parameter. How they are counted is described in [INFRASTRUCTURE_AND_DEVOPS.md](INFRASTRUCTURE_AND_DEVOPS.md#124-visitors).

```json
{
  "days": [{ "day": "2026-12-26", "visitors": 69, "views": 620 }],
  "pages": [{ "name": "/timer", "count": 196 }],
  "referrers": [{ "name": "google.com", "count": 43 }]
}
```

The newest day and the highest counts come first. Every day of the period is there, also one without visitors.

### 13.6 Moderation

| Method | Endpoint | Description |
|---|---|---|
| GET | `/admin/reports` | List the reports about profiles and messages, the oldest first |
| DELETE | `/admin/reports/{report_id}` | Dismiss a report |
| DELETE | `/admin/messages/{message_id}` | Delete a message of the chat and the reports about it |
| GET | `/admin/people/hidden` | List the hidden profiles, the latest first |
| POST | `/admin/people/{username}/hide` | Hide a profile and delete the reports about it |
| POST | `/admin/people/{username}/unhide` | Leave it to the owner again whether others see the profile |

A report has `id`, `text`, `reported_by` (a username), `created_at` and the `person` it is about, with the `username`, `display_name`, `avatar_media_id`, `bio` and `hidden_at` that the list of hidden profiles has as well. For a report about a message, `message` holds its `id` and a copy of its `text`; otherwise it is `null`. Deleting a message that is already gone answers with `204 No Content` too.

What administrators do is written to the log as `admin_profile_changed`, `admin_report_dismissed` and `admin_message_deleted`, with their id.

### 13.7 News

| Method | Endpoint | Description |
|---|---|---|
| GET | `/admin/news` | List all articles, drafts first, then the newest |
| POST | `/admin/news` | Create a draft |
| GET | `/admin/news/{article_id}` | Retrieve an article with its text |
| PUT | `/admin/news/{article_id}` | Replace the title, the text and the source |
| POST | `/admin/news/{article_id}/publish` | Show the article to readers |
| POST | `/admin/news/{article_id}/unpublish` | Make it a draft again |
| DELETE | `/admin/news/{article_id}` | Delete a draft, also one that was published before |

`POST` and `PUT` take the `title` (120 characters), the `text` (10,000 characters) and the `source`, which has a `name` and a `url` or is `null`. `PUT` also takes `based_on`, the `updated_at` of the article that the author has changed. If the article has changed since then, the answer is `409 Conflict`, as for lessons.

The `slug` of an article is made of its title when it is published for the first time. It and `published_at` then stay, so links keep working. Deleting a published article answers with `409 Conflict`.

Every change is written to the log as `admin_content_changed`, with the id of the administrator.

## 14. Media API

Pictures are stored in S3-compatible Object Storage. PostgreSQL stores their metadata and the references to them. Why they go through the API is described in [ADR-0014](decisions/ADR-0014-uploads-through-the-api.md).

### 14.1 Media Endpoints

| Method | Endpoint | Description | Access |
|---|---|---|---|
| GET | `/media/{media_id}` | Return a picture as WebP | Public |
| POST | `/admin/media` | Store a picture for a lesson | Admin |

A profile picture is stored with `PUT /users/me/avatar` (section 5).

### 14.2 Uploads

The body of an upload is the picture itself, without a form around it: a JPEG, PNG or WebP file of at most 1 MB and 16 million pixels, with at least 32 pixels on each side. The API recognises the format from the content and does not trust the `Content-Type`. It turns the picture upright, makes it smaller and stores it as WebP without metadata:

| Use | Size |
|---|---|
| Profile picture | A square of at most 384 × 384 pixels from the middle |
| Lesson image | At most 1600 × 1600 pixels, in its own shape |

`POST /admin/media` answers with `201 Created` and the value for the `src` of an image block, such as `{"src": "/media/20bcd902-0d47-402c-aaf3-a43ad867b07a"}`.

| Status | When |
|---|---|
| `413 Content Too Large` | The file is larger than 1 MB |
| `422 Unprocessable Entity` | The file is no picture that is accepted |
| `429 Too Many Requests` | The user has uploaded 20 profile pictures within an hour |
| `503 Service Unavailable` | The object storage is not configured or does not answer |

A picture never changes under its id, so `GET /media/{media_id}` lets browsers keep it for a year. Pictures that nothing refers to are deleted after a day.

## 15. Community API

What users see of each other. Only users with a visible profile, which is public and not hidden, appear in these answers. Friends also see each other while their profiles are private.

### 15.1 Public Profiles

| Method | Endpoint | Description | Access |
|---|---|---|---|
| GET | `/people/{username}` | Retrieve a profile that its owner shows to everyone, or to this user as a friend | Public |
| GET | `/people/me` | Retrieve one's own profile as others would see it, also while it is private | Authenticated |
| POST | `/people/{username}/report` | Tell the administrators what is wrong with a profile | Authenticated |

```json
{
  "username": "marta_cubes",
  "display_name": "Marta",
  "avatar_media_id": null,
  "bio": "Working on the cross.",
  "created_at": "2026-11-16T12:00:00Z",
  "solve_count": 37,
  "best_times": [{ "metric": "SINGLE", "time_ms": 21000 }],
  "stars": 10,
  "level": 1,
  "achievements": [{ "achievement": "FIRST_SOLVE", "earned_at": "2026-11-16T12:09:00Z" }]
}
```

`best_times` leaves out the averages that there are not enough solves for. `achievements` holds only those that are stored, the earliest first.

A profile that is hidden, or private and not of a friend, answers with `404 Not Found`, just like one that does not exist, so that nobody learns who has an account.

A report is `{"text": "…"}` with 1 to 500 characters, and answers with `204 No Content`. Another one about the same profile takes the place of the first. A user can send ten in an hour and cannot report themself (`422 Unprocessable Entity`).

### 15.2 Leaderboards

| Method | Endpoint | Description | Access |
|---|---|---|---|
| GET | `/leaderboards/{board}` | List the first hundred places | Public |
| GET | `/leaderboards/{board}/me` | Retrieve one's own place | Authenticated |

`board` is `SINGLE`, `AO5`, `AO12`, `AO100` or `STARS`.

```json
{
  "items": [
    {
      "place": 1,
      "value": 7340,
      "person": { "username": "marta_cubes", "display_name": "Marta", "avatar_media_id": null }
    }
  ]
}
```

`value` is in milliseconds, or in stars for `STARS`. Users with the same value share a place.

One's own place takes the latest solves into account, and brings them to the leaderboard as well: `{"is_visible": true, "place": 14, "value": 9120}`. `place` and `value` are `null` without anything to rank, and also when `is_visible` is `false`, because others do not see the profile.

### 15.3 Weekly Competition

| Method | Endpoint | Description | Access |
|---|---|---|---|
| GET | `/competition/results?week={monday}` | List the first hundred places of a week | Public |
| GET | `/competition/me` | Retrieve one's own solves of this week and the next cube | Authenticated |
| POST | `/competition/me/solves` | Save the solve of that cube | Authenticated |

`GET /competition/results`

```json
{
  "week": "2026-12-21",
  "starts_at": "2026-12-21T00:00:00Z",
  "ends_at": "2026-12-28T00:00:00Z",
  "is_running": true,
  "is_first": true,
  "items": [
    {
      "place": 1,
      "average_ms": 9120,
      "best_ms": 8200,
      "solves": [
        { "duration_ms": 9340, "penalty": "NONE" },
        { "duration_ms": 8200, "penalty": "NONE" },
        { "duration_ms": 9010, "penalty": "NONE" },
        { "duration_ms": 10480, "penalty": "NONE" },
        { "duration_ms": 7010, "penalty": "PLUS_TWO" }
      ],
      "person": { "username": "marta_cubes", "display_name": "Marta", "avatar_media_id": null }
    }
  ]
}
```

- `week` is a Monday and defaults to that of this week. A week without a competition is answered with `404`.
- `solves` holds all five in their order.
- `average_ms` is `null` for a DNF, and `best_ms` when every solve is a DNF.

`GET /competition/me`

```json
{
  "week": "2026-12-21",
  "ends_at": "2026-12-28T00:00:00Z",
  "solves": [{ "duration_ms": 9340, "penalty": "PLUS_TWO" }],
  "next_cube": {
    "corners": { "pieces": [7, 3, 4, 2, 5, 0, 6, 1], "orientation": [2, 0, 2, 2, 2, 2, 0, 2] },
    "edges": { "pieces": [5, 3, 0, 8, 9, 10, 6, 7, 4, 2, 1, 11], "orientation": [1, 0, 0, 0, 1, 0, 0, 0, 1, 1, 0, 0] }
  },
  "average_ms": null,
  "best_ms": 11340,
  "is_visible": true,
  "place": null
}
```

- `next_cube` is the state to scramble the cube to and not a list of moves, because only the client can search for them. It is `null` after the fifth solve. The numbers are those of cubing.js: `pieces` names the piece in each place, and `orientation` how often it is turned.
- `average_ms` and `place` stay `null` until the fifth solve. `place` is also `null` when `is_visible` is `false`.

`POST /competition/me/solves` takes `{"week": "2026-12-21", "number": 2, "duration_ms": 9340, "penalty": "NONE"}` and answers like `GET /competition/me`. `number` begins with 1. `409` is returned when the week is over, when the solve was already saved with another time, and when it is not the next one. Sending the same solve again changes nothing.

### 15.4 Friends

| Method | Endpoint | Description | Access |
|---|---|---|---|
| GET | `/friends` | Retrieve the friends with their best results, and the open requests | Authenticated |
| GET | `/friend-requests` | Count the users who wait for an answer | Authenticated |
| GET | `/friends/{username}` | Retrieve how the user stands to someone whose profile they see | Authenticated |
| PUT | `/friends/{username}` | Ask someone, or agree to their request | Authenticated |
| DELETE | `/friends/{username}` | End a friendship, refuse a request or take back one's own | Authenticated |
| POST | `/friend-links` | Replace one's own invitation link | Authenticated |
| POST | `/friend-links/open` | Retrieve who sent a link | Public |
| POST | `/friend-links/accept` | Become a friend of the one who sent the link | Authenticated |

`GET /friends`

```json
{
  "user": {
    "person": { "username": "yiheng", "display_name": "Yiheng", "avatar_media_id": null },
    "bests": { "SINGLE": 9120, "STARS": 40 }
  },
  "friends": [
    {
      "person": { "username": "marta_cubes", "display_name": "Marta", "avatar_media_id": null },
      "bests": { "SINGLE": 7340, "AO5": 8810 }
    }
  ],
  "requests": [],
  "asked": [],
  "link_code": "aKvZDdYdsmtLzjRiZpvDjw"
}
```

`bests` has the same values as the leaderboards, without those that there is nothing for. Those of the user take the latest solves into account, and those of friends are renewed every hour. `requests` holds who asks the user, and `asked` whom the user has asked, without those whose profile is private now.

`GET` and `PUT /friends/{username}` answer with `{"friendship": "ASKED"}`, which is `NONE`, `ASKED`, `ASKS_YOU` or `FRIENDS`. Asking again changes nothing. Someone whose profile the user does not see answers with `404 Not Found`. `DELETE` answers with `204 No Content`, whatever there was before.

`/friend-links` answers with `{"link_code": "…"}`. The other two take `{"code": "…"}` in the body, because the addresses of requests are logged, and answer with the person who sent the link. A code that was replaced, or whose owner has a hidden profile, answers with `404 Not Found`, and so does one's own when it is accepted.

A user who would have more than 200 friends or requests gets `409 Conflict`. Asking, accepting and replacing the link are limited to 30 each in an hour.

### 15.5 News

| Method | Endpoint | Description | Access |
|---|---|---|---|
| GET | `/news` | List the published articles, the newest first | Public |
| GET | `/news/{slug}` | Retrieve a published article | Public |

`GET /news?limit=10&offset=0`

```json
{
  "items": [
    {
      "slug": "a-new-world-record",
      "title": "A new world record",
      "text": "It took 2.76 seconds.\n\nThe one before took longer.",
      "source": { "name": "Example", "url": "https://example.com/records" },
      "published_at": "2026-12-26T12:00:00Z"
    }
  ],
  "pagination": { "limit": 10, "offset": 0, "total": 1 }
}
```

`limit` is `10` by default and `50` at most. The text is plain, and an empty line begins a new paragraph. `source` is `null` for news of Cubiland itself. A draft answers with `404 Not Found`.

### 15.6 Chat

| Method | Endpoint | Description | Access |
|---|---|---|---|
| GET | `/chat/rooms/{room}/messages` | List the messages of a room, the newest first | Authenticated |
| POST | `/chat/rooms/{room}/messages` | Write a message | Authenticated, with a visible profile |
| DELETE | `/chat/messages/{message_id}` | Delete a message of one's own | Authenticated |
| POST | `/chat/messages/{message_id}/report` | Report a message to the administrators | Authenticated |

`room` is `GENERAL` or `QUESTIONS`. The list has the usual `limit` (`50` by default, `100` at most), `offset` and `pagination`.

```json
{
  "id": "6f1f6c0e-6a5e-4d7e-9a43-0b9c5f0b7a11",
  "person": { "username": "marta_cubes", "display_name": "Marta", "avatar_media_id": null },
  "text": "Which cube do you use?",
  "created_at": "2026-12-26T12:00:00Z"
}
```

`POST` takes `{"text": "…"}` with 500 characters at most and answers with the message. More than one empty line in a row becomes one. A user whose profile others do not see gets `403 Forbidden`. Ten messages in a minute are allowed, and ten reports in an hour. A second report by the same user about the same message takes the place of the first.

Every route answers with `404 Not Found` while the chat is switched off.

### 15.7 Features

`GET /features` is public and tells the frontend which parts of the product are switched on: `{"chat": false, "premium": false, "google_sign_in": false, "bluetooth": false}`. They follow from the settings of the server, such as `CHAT_ENABLED`.

## 16. Premium API

Premium is a subscription that is paid at Stripe. Why it is built like this is recorded in [ADR-0016](decisions/ADR-0016-payments-with-stripe-checkout.md).

### 16.1 Premium Endpoints

| Method | Endpoint | Description | Access |
|---|---|---|---|
| GET | `/premium/plans` | List what Premium costs | Public |
| GET | `/premium/me` | Retrieve one's own subscription | Authenticated |
| POST | `/premium/checkout` | Get the address of the page for paying | Authenticated |
| POST | `/premium/portal` | Get the address of the page for changing or cancelling the subscription | Authenticated |
| POST | `/webhooks/stripe` | Take a message of Stripe | Signed by Stripe |

`GET /premium/plans`

```json
{
  "items": [
    { "plan": "MONTHLY", "amount": 499, "currency": "EUR" },
    { "plan": "YEARLY", "amount": 4990, "currency": "EUR" }
  ]
}
```

`amount` is in the smallest unit of the currency. The prices are those at Stripe, and the API reads them again every hour.

`GET /premium/me`

```json
{
  "subscription": {
    "plan": "YEARLY",
    "period_ends_at": "2027-12-26T18:02:11Z",
    "is_cancelled": false,
    "is_past_due": false
  }
}
```

- `subscription` is null without Premium.
- `?paid=true` makes the API ask Stripe when it knows of no subscription. The page after a payment sends it, so that Premium begins even if the message from Stripe is lost.
- `period_ends_at` is when the subscription is paid again, or when it ends if `is_cancelled` is true.
- `is_past_due` is true while Stripe tries a failed payment again.

`POST /premium/checkout` accepts `{"plan": "YEARLY"}`. This request and `POST /premium/portal` return `{"url": "https://checkout.stripe.com/…"}`, to which the frontend leads. Each address belongs to one user and works for a short time. Every address can ask for them 20 times an hour.

| Status | Meaning |
|---|---|
| `404` | Premium is switched off, or the user of `/premium/portal` has never paid |
| `409` | The user of `/premium/checkout` already has Premium |
| `503` | Stripe does not answer. Nothing was charged |

### 16.2 Messages of Stripe

`POST /webhooks/stripe` returns `204 No Content`, or `400 Bad Request` if the signature of the message is wrong or older than five minutes. It uses only the messages `customer.subscription.*` and `customer.deleted`. A message says whose subscription has changed; what it is now is always read from Stripe, so the order of the messages does not matter, and neither does one that comes twice. If Stripe does not answer that question, the API returns `503`, and Stripe sends the message again later.

The route also works while Premium is switched off, because subscriptions can still be running then.

## 17. Authorization Rules

The API uses role-based access control with the roles `USER` and `ADMIN`.

| Resource | User | Admin |
|---|---|---|
| Own profile | Read / Update | Read / Update |
| Visible profiles of others | Read / Report | Read / Report / Hide |
| Own competition solves | Read / Create | Read / Create |
| Own friends, requests and invitation link | Read / Create / Delete | Read / Create / Delete |
| Own subscription | Read / Create / Change at Stripe | Read / Create / Change at Stripe |
| Own chat messages | Read / Create / Delete | Read / Create / Delete |
| Chat messages of others | Read / Report | Read / Report / Delete |
| Own settings | Read / Update | Read / Update |
| Published courses and lessons | Read | Read |
| Published news | Read | Read |
| Own learning progress | Read / Update | Read / Update |
| Own solve records | Read / Create / Update / Delete | Read / Create / Update / Delete |
| Own statistics | Read | Read |
| Own drill results | Read / Create | Read / Create |
| Own attempts at algorithms | Read / Create | Read / Create |
| Course management | No access | Authorized management |
| Section management | No access | Authorized management |
| Lesson management | No access | Authorized management |
| News management | No access | Authorized management |
| Media management | No access | Authorized management |
| Visits | No access | Read |

Premium is no role. Whether a user has it is checked against the subscription for every request that needs it.

All ownership and role checks are performed by the backend. Administrative permissions must never be inferred from frontend state or route visibility.

## 18. Pagination, Filtering and Sorting

Collection endpoints use offset pagination where the result set can grow.

| Parameter | Description |
|---|---|
| `limit` | Maximum number of returned records; default `20`, maximum `100` (solves: `1000`, news: `50`) |
| `offset` | Number of records to skip; default `0` |
| `sort_by` | Supported field to sort by, where applicable |
| `sort_order` | `asc` or `desc` |
| `from` | Inclusive start of a date-time range, where applicable |
| `to` | Inclusive end of a date-time range, where applicable |

Each endpoint documents which filters and sorting fields it supports. Unsupported fields and invalid values return a validation error.

Cursor pagination is not required for the MVP and may be introduced later if scale or query performance requires it.

## 19. API Versioning

The API uses URL-based versioning.

Initial version:

`/api/v1`

Breaking changes that cannot be introduced compatibly require a new API version. Backward-compatible additions may be introduced within the current version.

## 20. Validation and Error Handling

All incoming requests are validated by the backend.

Validation includes:

- Required fields and data types.
- Field length and numeric boundaries.
- Allowed enum values.
- UUID and timestamp formats.
- Resource existence and parent-child relationships.
- Ownership and authorization.
- Publication and other domain business rules.
- Pagination, filtering and sorting parameters.

The API distinguishes validation, authentication, authorization, not-found, conflict, rate-limit and unexpected internal errors. The response format is defined in Section 3.4.

## 21. API Security Requirements

The API must:

- Require HTTPS in production.
- Validate authentication credentials and token state.
- Enforce server-side role and ownership checks.
- Prevent unauthorized access to user-owned resources.
- Validate all incoming data.
- Protect administrative endpoints.
- Avoid exposing sensitive internal information.
- Apply rate limits to authentication and other sensitive operations.
- Keep secrets and credentials outside API responses and source control.
- Validate media upload authorization, file metadata and object references.

Detailed token lifecycle, cookie/header transport, password policy and security controls are defined in `AUTHENTICATION_AND_SECURITY.md`.

## 22. API Documentation

FastAPI generates the OpenAPI schema and interactive API documentation.

The OpenAPI contract must describe:

- Endpoints and HTTP methods.
- Path and query parameters.
- Request and response schemas.
- Authentication requirements.
- Possible status codes.
- Error response formats.
- Enum values and validation constraints.

The documented API contract must remain consistent with implemented backend behavior.

## 23. Remaining Decisions

The following items are intentionally outside the scope of this API contract or require product/security policy decisions:

| Decision | Status |
|---|---|
| Access and refresh token lifetimes and refresh-token transport | Defined in `AUTHENTICATION_AND_SECURITY.md` |
| Password policy and account verification requirements | Defined in `AUTHENTICATION_AND_SECURITY.md` |
| Exact statistics formulas, DNF trimming and rounding | Defined in `../02-requirements/BUSINESS_RULES.md`, section 6.1 |
| Final allowed media MIME types and maximum file sizes | Deployment/product configuration |
| Exact rate-limit thresholds | Deployment/security configuration |
| Production domain and object-storage provider | Infrastructure configuration |

The API conventions, endpoint groups, pagination contract, solve payload conventions, learning progress states, content publication behavior and media upload flow are defined for the MVP.

## 24. Related Documents

- `SYSTEM_ARCHITECTURE.md`
- `BACKEND_ARCHITECTURE.md`
- `DOMAIN_AND_DATABASE.md`
- `AUTHENTICATION_AND_SECURITY.md`
- `INFRASTRUCTURE_AND_DEVOPS.md`
- `README.md`
