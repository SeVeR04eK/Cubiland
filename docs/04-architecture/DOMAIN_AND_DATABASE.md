# Domain and Database

**Project:** Cubiland  
**Document:** Domain and Database  
**Status:** Proposed Design  
**Scope:** MVP

## 1. Overview

This document describes the core domain model and database design for Cubiland.

The application uses PostgreSQL as its primary relational database.

The database model is designed around the MVP capabilities:

- User accounts and profiles.
- Courses, sections and lessons.
- Learning progress.
- Solve records and solve history.
- Basic statistics.
- Essential user settings.

The design follows the Modular Monolith architecture and keeps business ownership of data within the corresponding backend modules.

## 2. Database Technology

| Technology | Responsibility |
|---|---|
| PostgreSQL | Primary relational database |
| SQLAlchemy 2.0 AsyncIO | ORM and asynchronous database access |
| Alembic | Database schema migrations |
| Redis | Caching, not persistent source of truth |
| S3-compatible Object Storage | Images and learning materials |

All persistent application data must be stored in PostgreSQL unless an explicitly documented external storage requirement applies.

### 2.1 Shared Infrastructure

The reusable SQLAlchemy foundation lives in `backend/src/infrastructure/database/`:

- `engine.py` creates one async engine and session factory from application settings.
- `session.py` provides a request-scoped `AsyncSession` dependency and never commits implicitly.
- `base.py` defines the typed declarative base and metadata naming conventions.
- `model_registry.py` is the Alembic import point for ORM models owned by business modules.

The FastAPI lifespan disposes the engine at shutdown. Application operations
own transaction boundaries and should commit or roll back explicitly. Database
tests use a dedicated PostgreSQL database that must be named `cubiland_test`
on a local host;
CI creates a separate test database alongside its disposable migration
database. No domain tables are introduced by this shared foundation.

## 3. Domain Overview

The core domain is divided into the following areas:

| Domain | Main Entities |
|---|---|
| Identity & Access | User, Role, RefreshSession, EmailVerificationToken, PasswordResetToken, Email Outbox message |
| User Profiles | UserProfile, UserSettings |
| Learning | Course, CourseSection, Lesson, UserLessonProgress |
| Content Management | Course, CourseSection, Lesson |
| Media | MediaAsset |
| Solving | Solve, SolveSession |
| Statistics | Derived statistics based on Solve records |
| Practice | DrillResult |
| Algorithms | AlgorithmAttempt |
| Progression | AchievementAward, CompletedChallenge, Goal |
| Shop | CoinEntry, Look |
| Community | Report, Standing, Competition, CompetitionEntry, Friend, FriendLink, Message |
| News | Article |
| Premium | PremiumAccount |
| Reminders | LessonReminder |
| Analytics | DailyCount |

## 4. Core Entities

### 4.1 User

Represents a registered Cubiland account.

Responsibilities:

- Account identity.
- Authentication-related account data.
- Ownership of private application data.
- Account identity referenced by `UserProfile.user_id`.
- Association with user roles.

The User entity is the owner of user-specific resources, including solve records and learning progress.

Candidate attributes:

- `id`
- `email`
- `password_hash` (nullable; a user who only signs in with Google has none)
- `is_active`
- `is_verified`
- `created_at`
- `updated_at`

For the MVP, email is the account identifier. Email addresses must be normalized before storage and compared case-insensitively. A unique database constraint must enforce one account per normalized email address.

Email verification and account recovery requirements are defined separately in the authentication and security design.

#### Identity Domain Foundation

The Identity domain represents a user with a UUID v4 `UserId`, normalized `Email`,
encoded `PasswordHash`, active and verified state, and timezone-aware UTC
creation and update timestamps. The `User` entity owns its account-state
transitions; it does not depend on persistence or framework code. User-facing
profile information, including username, belongs to the separate User Profiles
module. `UserId` is defined in the backend's shared kernel
(`src/shared/domain`) because every module that owns user data refers to the
account by it; Identity issues it when the account is created.

- New users are active and unverified. Email verification is required before
  access to protected functionality.
- Email addresses are trimmed and case-folded, validated for basic email
  structure, and unique after normalization.
- `PasswordHash` is an immutable, opaque, non-empty string value object. The
  Domain does not inspect or enforce an algorithm-specific hash format.
  Infrastructure is responsible for hashing plaintext passwords and verifying
  them against stored hash values, using the Argon2id algorithm selected for
  the MVP in `AUTHENTICATION_AND_SECURITY.md`. Plaintext passwords are not part
  of the User entity or Domain value objects.
- Repeating activation, deactivation, or email verification is idempotent and
  does not change `updated_at`. Successful state changes update `updated_at` in
  UTC and cannot move it backwards. Verification is one-way.
- The domain repository is an asynchronous contract; its persistence
  implementation belongs to Infrastructure.

### 4.2 Role

Represents an authorization role assigned to a user.

Initial roles:

- `USER`
- `ADMIN`

Roles determine access to protected application functionality.

The MVP uses role-based access control with the `USER` and `ADMIN` roles. Roles are stored separately and assigned through a many-to-many user-role relationship. The backend enforces permissions on every protected operation; the frontend is not an authorization boundary.

A separate granular permission entity is not required for the MVP. The model can be extended if finer-grained permissions become necessary.

### 4.3 UserProfile

Stores user-facing profile information.

Responsibilities:

- Display information.
- Approved editable profile fields.
- Profile-related preferences where applicable.

MVP attributes:

- `id`
- `user_id`
- `username` (unique, normalized)
- `display_name`
- `avatar_media_id` (nullable reference to `MediaAsset`)
- `bio` (nullable)
- `is_public`
- `hidden_at` (nullable)
- `created_at`
- `updated_at`

The profile is private by default. Its owner can make it public, and an administrator can hide it, which sets `hidden_at`. Others see it only if it is public and not hidden.

The User Profiles module owns `Username` and its domain validation. Usernames
are trimmed, normalized to lowercase, and limited to 3–30 ASCII letters, digits,
or underscores. Username comparisons are case-insensitive, and usernames must
be unique after normalization. Display names are at most 30 characters and
bios at most 500 characters; neither may contain NUL characters, which
PostgreSQL text columns cannot store. The owner can change their username,
display name and bio. They upload a picture instead of naming one, so
`avatar_media_id` always refers to an asset. `UserProfile.user_id`
identifies the owning UUID v4 `User`; a profile cannot be created without its
owner. The database design permits at most one profile per user. Profile
deletion and account deletion/cascade behavior are not defined by the current
architecture and must be resolved before lifecycle behavior is introduced.

### 4.4 UserSettings

Stores user-specific application preferences.

Settings are limited to the features approved for the MVP.

MVP settings are stored as structured JSONB in `settings_data`, validated by the backend against a defined settings schema. They cover the timer: inspection with its alerts, countdown and penalties, the hold duration, what stops the timer, the shown precision and saving solves automatically. The starting point, the answer to the question after signing up, is stored with them. Their values, defaults and effects are listed in `API_DESIGN.md`, section 5.2.

Attributes (`user_profile_settings`):

- `user_id` (primary key)
- `settings_data`
- `created_at`
- `updated_at`

Rules:

- The settings record has a one-to-one relationship with `User`. It is created when the user first changes a setting; until then the defaults apply.
- `settings_data` contains every setting that existed when the record was last changed. A later setting gets its documented default when the record is read, so adding one needs no migration. Removing or renaming an allowed value needs a migration of the stored data.
- Updates lock the record, so that concurrent partial updates keep each other's changes.
- Deleting the account deletes its settings.

A timer sound is not part of the settings: the timer makes no sound apart from the inspection alerts. Redis is not used as persistent storage for settings.

### 4.5 Course

Represents a learning course.

Responsibilities:

- Course information.
- Course description.
- Publication status.
- Course ordering.
- Association with course sections.

Candidate attributes:

- `id`
- `title`
- `description`
- `puzzle`
- `skill_level` (`BEGINNER`, `INTERMEDIATE` or `ADVANCED`)
- `needs_premium` (whether its lessons open only with Premium)
- `status`
- `source` (`FILES`, or `PANEL` once an administrator has changed the course)
- `position`
- `created_at`
- `updated_at`
- `published_at`

A thumbnail is not stored, because the MVP design shows none.

A course may contain multiple ordered sections.

Only published courses available to the user may be displayed through normal learning flows.

### 4.6 CourseSection

Represents an ordered section within a course.

Responsibilities:

- Section information.
- Association with a parent course.
- Ordering of sections.

Candidate attributes:

- `id`
- `course_id`
- `title`
- `description`
- `position`
- `created_at`
- `updated_at`

A course section belongs to exactly one course.

A section may contain multiple lessons.

### 4.7 Lesson

Represents an individual learning unit.

Responsibilities:

- Lesson title and content.
- Ordering within a section.
- Publication availability.
- Association with learning materials.

Candidate attributes:

- `id`
- `section_id`
- `title`
- `content`
- `position`
- `status`
- `created_at`
- `updated_at`
- `published_at`

Lesson content is stored as structured JSONB. The payload supports ordered content blocks, such as headings, paragraphs, lists, images, and embedded media references. The backend validates the payload against a versioned content schema before saving or publishing it.

An image block refers to a file of the frontend, such as `/lessons/cfop/cross.svg`, or to a `MediaAsset` that was uploaded in the admin panel, such as `/media/<id>`. The video of a lesson is written from its blocks for each request, so nothing about it is stored.

### 4.8 UserLessonProgress

Represents a user's progress through an individual lesson.

Responsibilities:

- Persisting lesson progress.
- Tracking lesson completion.
- Supporting course resumption.

Candidate attributes:

- `id`
- `user_id`
- `lesson_id`
- `status`
- `completed_at`
- `created_at`
- `updated_at`

A user may have only one progress record for a particular lesson.

Course progress can be derived from the user's lesson progress records.

For the MVP, a lesson is marked complete through an explicit user action. The states are `NOT_STARTED`, `IN_PROGRESS`, and `COMPLETED`. More complex completion rules, such as quizzes or required video watch time, are out of MVP scope.

- The record is created when the user opens or completes the lesson. A lesson without a record is `NOT_STARTED`, so this state is never stored. `created_at` is therefore also the time the lesson was started.
- Lessons are completed one by one, in the order of the course. A lesson is locked until every published lesson before it is completed. Locks are derived from the progress records and are not stored.
- Progress only moves forward. Opening or completing a completed lesson again changes nothing, and `completed_at` keeps the time of the first completion. A completed lesson stays open, also when a new lesson is added before it.
- A unique constraint on (`user_id`, `lesson_id`) prevents duplicate progress records.
- Deleting the account deletes its progress. A lesson with progress cannot be deleted, only archived.

### 4.9 Solve

Represents a completed solving attempt saved by a user.

Responsibilities:

- Storing solve duration.
- Associating the solve with its owner.
- Providing data for solve history.
- Serving as the source for statistics calculations.

Candidate attributes:

- `id`
- `user_id`
- `duration`
- `solved_at`
- `created_at`
- `updated_at`

The solve duration is stored as an integer number of milliseconds (`duration_ms`, BIGINT). Floating-point values are not used for elapsed-time storage.

Penalty is represented by a dedicated enum with `NONE`, `PLUS_TWO`, and `DNF` values. The raw measured duration remains unchanged; the penalty is applied by statistics calculations rather than by overwriting the measured duration.

A solve that was timed in steps also stores when each step but the last one ended (`step_ends_ms`, an integer array). The lengths of the steps follow from these times and the duration, so they always add up to it. Which steps they are is not stored: three are cross, F2L and last layer, four are cross, F2L, OLL and PLL.

A solve may have a scramble, which is generated in the browser with cubing.js and stored as text. Every solve belongs to a `SolveSession`, which groups solves into user-owned practice sessions. Clients may choose the solve's `id`, so that a repeated save does not store it twice. Users can write a note and a reconstruction, which is the solution as text, to a saved solve. Device metadata is not required for the MVP. The Statistics domain logic implements the calculation rules in section 6.1 of `../02-requirements/BUSINESS_RULES.md`.

### 4.10 MediaAsset

Represents a picture in the Object Storage. It belongs to the Media module.

Attributes:

- `id` (UUID, random, because it is also the address of the picture)
- `kind` (`PROFILE_PICTURE` or `LESSON_IMAGE`)
- `size` (in bytes)
- `created_at`

The place in the storage follows from the kind and the id. An asset never changes: a new picture is a new asset. It has no owner, because it lives as long as something refers to it: a profile by `avatar_media_id`, or a lesson by the `src` of an image block. An hourly task deletes what has been without a reference for a day, the file first and then the row. `src/composition/media.py` lists the references, because the module does not know the others.

### 4.11 SolveSession

Represents a user-owned grouping of solve attempts.

Candidate attributes:

- `id`
- `user_id`
- `name`
- `puzzle` (`CUBE_2`, `CUBE_3` or `CUBE_4`)
- `folder`
- `created_at`
- `updated_at`

`puzzle` is the cube that all solves of the session are made with, so a solve does not store it. It never changes. Statistics read one session, or all sessions with one cube, and never put different cubes together.

`folder` is the name of the folder that the user has put the session into, or empty. There is no table for folders, because a folder has nothing but its name and is never empty.

A session belongs to exactly one user and may contain multiple solves. Every solve belongs to exactly one session of the same user, which a composite foreign key enforces. The first session is created automatically, and users can create, rename and delete further ones. Deleting a session deletes its solves.

### 4.12 RefreshSession

Represents an authenticated login session and supports refresh-token rotation and revocation. It is implemented as the `RefreshSession` entity and the `identity_refresh_sessions` table.

Attributes:

- `id`
- `user_id`
- `token_hash` (unique SHA-256 hash of the refresh token)
- `token_family_id`
- `created_at`
- `expires_at`
- `last_used_at` (nullable; set when the token is used for a successful rotation)
- `revoked_at`
- `replaced_by_session_id` (nullable, unique reference to the replacement session record)
- `browser` and `system` (nullable; names for the user to recognize the session by)

Refresh tokens are never stored in plaintext. Only a cryptographic hash is persisted in PostgreSQL. Each successful refresh rotates the token: the presented token is invalidated and a new token hash is stored. Reuse of a previously rotated token is treated as a potential compromise and causes the associated token family/session chain to be revoked.

Logout revokes the current session. The database update and token rotation must be performed transactionally. Redis is not the source of truth for session validity.

### 4.13 Authentication Token Persistence

The `RefreshSession` records are persisted in PostgreSQL and indexed by user, token family, expiry, and revocation state as appropriate. Records are deleted once they have expired; until then they are kept, also after they were replaced, to detect the reuse of a refresh token.

### 4.14 Identity Tokens and Email Outbox

The Identity module also persists:

- **EmailVerificationToken** (`identity_email_verification_tokens`): SHA-256 `token_hash` (primary key), `user_id`, `expires_at`, nullable `consumed_at`. A partial unique index allows at most one unconsumed token per user.
- **PasswordResetToken** (`identity_password_reset_tokens`): SHA-256 `token_hash` (primary key), `user_id`, `created_at`, `expires_at`, nullable `consumed_at`. Check constraints enforce the hash format, expiry after creation, and consumption within the token lifetime.
- **EmailChange** (`identity_email_changes`): `user_id` (primary key), `new_email`, unique SHA-256 `token_hash`, `created_at`, `expires_at`. A user has one row at most, and only until the link is opened, replaced, or invalidated by a new password.
- **GoogleAccount** (`identity_google_accounts`): `user_id` (primary key), unique `subject`, the number that Google gives to an account for good, `email`, `connected_at`. A user has one row at most.
- **Email Outbox message** (`identity_email_outbox`): `id`, `user_id`, `encrypted_payload`, delivery `status` (`pending`, `processing`, `sent`, `failed`), `attempt_count`, `available_at`, lease fields, and failure/sent timestamps. Raw tokens exist only inside the encrypted payload.

All five reference `identity_users` with `ON DELETE CASCADE`. Raw verification, reset and email-change tokens are never stored in plaintext columns.

### 4.15 DrillResult

Represents what came out of a practice drill that a user finished.

Attributes:

- `id`
- `user_id`
- `drill`
- `case_id`
- `attempt_count`
- `success_count`
- `average_ms`
- `finished_at`
- `created_at`

`drill` is one of `NAME_THE_CASE`, `ONE_ALGORITHM`, `SLOWEST_CASES`, `WHITE_CROSS` and `SLOW_SOLVE`. It decides which of `case_id`, `success_count` and `average_ms` a result has; `API_DESIGN.md`, section 9.2, lists them. The domain checks this rule, so that a new drill needs no migration. The single answers and times of a drill are not part of its result.

`case_id` names a case, such as `pll-t`. It has no foreign key, because the cases are content of the frontend. As with solves, clients choose the `id`, so that a repeated save does not store a result twice. Results never change and are deleted with the account.

### 4.16 AlgorithmAttempt

Represents one time a user did the moves of a case.

Attributes:

- `id`
- `user_id`
- `case_id`
- `duration_ms`
- `performed_at`
- `created_at`

`case_id` names one of the 21 cases of PLL, the 57 of OLL or the 41 of F2L, such as `pll-t`. The domain knows these ids; there is no table of cases, because their moves and pictures are content of the frontend. As with solves, clients choose the `id`, so that a repeated save does not store an attempt twice.

The best time of a case is calculated from its attempts and not stored. Attempts never change and are deleted with the account.

Two more tables have at most one row per user and case, and are deleted with the account too. A `CaseMark` (`algorithms_case_marks`) says whether the user is learning a case or has learned it. A `ChosenAlgorithm` (`algorithms_chosen_algorithms`) holds the moves that the user chose in place of the usual ones. It stores the moves and not a number, so that a choice means the same after the list of algorithms has changed.

### 4.17 AchievementAward

Represents an achievement that a user has earned.

Attributes:

- `user_id`
- `achievement`
- `earned_at`
- `created_at`

The user and the achievement together are the primary key, so that an achievement is never awarded twice. `achievement` is a name such as `FIRST_SOLVE`. The domain knows the achievements, what they ask for and how many stars they are worth; there is no table of them.

`earned_at` is the moment of the solve, lesson, drill or attempt that brought the achievement. The award has no reference to it, because it stays when a solve is deleted. Stars and levels are calculated from the awards and not stored. Awards never change and are deleted with the account.

### 4.18 CoinEntry

Represents coins that a user has earned or spent.

Attributes:

- `user_id`
- `source`
- `reference`
- `amount`
- `happened_at`
- `created_at`

`source` is `ACHIEVEMENT`, `CHALLENGE`, `LESSON` or `PURCHASE`, and `reference` names the achievement, the week and the kind of the challenge, the lesson or the item. Together with the user they are the primary key, so that nothing is rewarded or bought twice. `amount` is negative for a purchase.

The balance is the sum of the entries and is not stored. What a user owns follows from the purchases and is not stored either. The domain knows the items, their prices and how many coins an achievement, a challenge or a lesson brings; there is no table of them. `amount` keeps what was granted or paid when a price changes later. `reference` is no foreign key, because the coins stay when a lesson is removed. Entries never change and are deleted with the account.

### 4.19 Look

Represents the items of the shop that a user has in use.

Attributes:

- `user_id`
- `digits`
- `mat`
- `stickers`
- `created_at`
- `updated_at`

The user is the primary key. Without a row, the free item of each kind is in use. A purchase locks the row of its user, so that two purchases at the same time cannot spend the same coins.

### 4.20 DailyCount

Represents one number of one day in UTC.

Attributes:

- `day`
- `kind`
- `name`
- `count`

`kind` is `VISITORS`, `PAGE` or `REFERRER`. `name` is the path of the page or the host of the site that led here, and empty for visitors. The three together are the primary key. The table has no reference to a user, because nothing in it is about one.

### 4.21 Goal

Represents a time that a user wants to beat, or a number of solves for each day.

Attributes:

- `user_id`
- `kind`
- `target`
- `set_at`

The user and the kind together are the primary key, so that there is one goal of each kind at most. `kind` is `SINGLE`, `AO5`, `AO12`, `AO100` or `SOLVES_A_DAY`, and `target` is in milliseconds or in solves. Whether a goal is reached is not stored, because it follows from the solves. Goals are deleted with the account.

### 4.22 Report

Represents what a user finds wrong with the profile or a message of another.

Attributes:

- `id`
- `reporter_id`
- `reported_id`
- `text`
- `created_at`
- `message_id` and `message_text` (empty for a report about the profile)

There is one report by a user about the same profile or the same message at most; a second one takes its place. The text of the message is a copy, and `message_id` is no foreign key, because the report outlives the message. A report has no status, because it is deleted when an administrator has dealt with it, or with the account of either user.

### 4.23 Standing

Represents the best that a user has reached on a leaderboard.

Attributes:

- `user_id`
- `board`
- `value`

The user and the board together are the primary key. `board` is `SINGLE`, `AO5`, `AO12`, `AO100` or `STARS`, and `value` is in milliseconds or in stars. Everything in it follows from the solves and achievements, so the table can be emptied at any time. Only users with a visible profile or with friends have standings, which are deleted with the account. A leaderboard shows only those with a visible profile.

### 4.24 CompletedChallenge

Represents a weekly challenge that a user has completed.

Attributes:

- `user_id`
- `week`
- `kind`
- `completed_at`

The three together are the primary key. `week` is the Monday it begins with, and `kind` is `SOLVES`, `SOLVE_DAYS`, `ALGORITHMS`, `CASES` or `DRILLS`. Which challenges a week has follows from its date, so there is no table of them. The progress of a challenge is not stored, because it follows from the solves, attempts and drills. Rows never change and are deleted with the account.

### 4.25 Competition

Represents the competition of a week.

Attributes:

- `week`
- `cubes`

`week` is the Monday it begins with and the primary key. `cubes` holds the states of the five cubes as JSON. A competition never changes.

### 4.26 CompetitionEntry

Represents what a user has solved in a competition.

Attributes:

- `user_id`
- `week`
- `durations_ms`
- `penalties`
- `finished_at`
- `average_ms`
- `best_ms`

The user and the week together are the primary key. `durations_ms` and `penalties` hold the measured time and the penalty of each solve in the order of the cubes. `finished_at` is set with the fifth solve. `average_ms` and `best_ms` follow from the solves and are stored to rank the entries; `NULL` stands for a DNF. Entries are deleted with the account.

### 4.27 Friend

Represents that a user has added someone as a friend.

Attributes:

- `user_id`
- `friend_id`
- `created_at`

Both users together are the primary key. Two users are friends when each has added the other. A single row is a request. Both rows are deleted when either of them ends it, and with the account of either user.

### 4.28 FriendLink

Represents the link with which a user invites friends.

Attributes:

- `user_id`
- `code`

The user is the primary key, and `code` is unique. It is stored as it is and not as a hash, because its owner sees it again. It opens nothing but the way to become a friend.

### 4.29 Article

Represents news that administrators have written.

Attributes:

- `id`
- `title`
- `text`
- `source_name` and `source_url` (both or neither)
- `is_published`
- `slug` and `published_at` (empty until it is published for the first time)
- `created_at`
- `updated_at`

`slug` is unique and names the article in addresses. Who wrote an article is not stored, but in the log.

### 4.30 Message

Represents what a user has written in the chat.

Attributes:

- `id`
- `room`
- `author_id`
- `text`
- `created_at`

`room` is `GENERAL` or `QUESTIONS`. Messages never change. They are deleted after 90 days, and with the account of their author. Only those of users with a visible profile are shown.

### 4.31 PremiumAccount

Represents what is known here about a user who has opened the page for paying.

Attributes:

- `user_id`
- `customer_id`
- `plan`
- `started_at`
- `period_ends_at`
- `is_cancelled`
- `is_past_due`

`customer_id` is the number of the user's customer account at Stripe, and unique. The other attributes are a copy of the subscription there, and all empty without one. `plan` is `MONTHLY` or `YEARLY`. The copy is renewed from Stripe whenever Stripe sends a message, and when it says that the paid time is over. Nothing about cards or payments is stored.

A subscription gives Premium until `period_ends_at`. If it is not cancelled, it does so for three more days, because the message about the next payment can be late.

### 4.32 LessonReminder

Represents when a user wants to be reminded of their next lesson. It is deleted when the reminders are turned off.

Attributes:

- `id`
- `user_id`
- `weekdays`
- `time`
- `time_zone`
- `next_at`
- `unanswered_count`
- `last_sent_at`

`id` is also the code in the link that turns the reminders off, so it is only shown to the user. `next_at` is the next of the chosen times and is calculated again after each. `unanswered_count` says how many emails there have been since the user's last lesson.

## 5. Entity Relationships

The main relationships are:

| Relationship | Cardinality |
|---|---|
| User → UserProfile | One-to-One |
| User → UserSettings | One-to-One |
| User → Roles | Many-to-Many |
| User → RefreshSession | One-to-Many |
| User → EmailVerificationToken | One-to-Many (at most one unconsumed) |
| User → PasswordResetToken | One-to-Many |
| User → Solve | One-to-Many |
| User → SolveSession | One-to-Many |
| SolveSession → Solve | One-to-Many |
| User → DrillResult | One-to-Many |
| User → AlgorithmAttempt | One-to-Many |
| User → AchievementAward | One-to-Many |
| User → Goal | One-to-Many |
| User → GoogleAccount | One-to-One (optional) |
| User → PremiumAccount | One-to-One (optional) |
| User → LessonReminder | One-to-One, while the reminders are on |
| User → CoinEntry | One-to-Many |
| User → Look | One-to-One (optional) |
| User → UserLessonProgress | One-to-Many |
| Course → CourseSection | One-to-Many |
| CourseSection → Lesson | One-to-Many |
| Lesson → UserLessonProgress | One-to-Many |
| Lesson → MediaAsset | Many-to-Many, by the image blocks of the content |
| User → Report | One-to-Many (as reporter and as reported) |
| User → CompletedChallenge | One-to-Many |
| User → CompetitionEntry | One-to-Many (one for each week) |
| User → Friend | One-to-Many (as the one who added and as the one who was added) |
| User → FriendLink | One-to-One |
| User → Message | One-to-Many |
| Competition → CompetitionEntry | One-to-Many, by the week |
| User → Standing | One-to-Many (at most one for each leaderboard) |
| UserProfile → MediaAsset | Zero-or-One (the profile picture) |

### 5.1 Learning Hierarchy

The learning content follows this hierarchy:

`Course → CourseSection → Lesson`

Each level has an explicit ordering attribute.

### 5.2 User Learning Progress

A user can have progress records for multiple lessons.

Each progress record connects one user with one lesson.

A unique constraint must prevent duplicate progress records for the same user and lesson.

### 5.3 Solve Ownership

Each solve belongs to exactly one user.

A user can access and modify only their own solve records, subject to the approved operation policies.

## 6. Database Constraints and Integrity

The database must enforce data integrity wherever possible.

### 6.1 Primary Keys

Every persistent entity must have a primary key.

Persistent entities use UUID v4 primary keys. UUIDs are generated by the application or database using a cryptographically secure UUID implementation. Foreign keys use the same UUID type.

Exceptions: the seeded `identity_roles` lookup table uses an integer primary key (with a unique role name), and single-use token tables use the token's SHA-256 hash as their primary key. A table whose rows exist once for each user, or for each user and something with a name or a date, uses those columns as its primary key, so that the database itself rules out a second row. The sections above say where.

### 6.2 Foreign Keys

Relationships between entities must be represented through foreign keys.

Foreign-key constraints must prevent invalid references.

### 6.3 Unique Constraints

The following uniqueness requirements apply:

- Normalized account email must be unique (case-insensitive).
- `UserProfile.username` must be unique after normalization.
- `Report.reporter_id` and `Report.reported_id` must be unique together.
- A user must have at most one profile record.
- A user must have at most one settings record.
- A user must have at most one progress record per lesson.
- A user must have at most one award per achievement.
- A user must have at most one competition entry per week.
- A user must have at most one coin entry per achievement, challenge of a week, lesson and item.
- A user must have at most one look.
- Role identifiers must be unique.
- Refresh-token hashes must be unique.
- A session must belong to exactly one user.
- Revoked or expired sessions must not be accepted for token refresh.
- Token rotation must invalidate the previous refresh-token hash atomically before the replacement token is accepted.

### 6.4 Not Null Constraints

Required attributes must use database-level NOT NULL constraints.

Optional profile fields and metadata may remain nullable where appropriate.

### 6.5 Ownership and Data Isolation

Every user-owned resource must be associated with its owner.

The backend must enforce ownership checks before returning, updating or deleting private user data.

Database queries must be scoped to the authenticated user where applicable.

## 7. Course Content Management

Course content is kept as files in the repository and loaded with a backend import command that creates or updates records by stable identifiers. In the Admin Panel, administrators change these courses and write new ones. Each course has one source, the files or the panel, so that neither writes over the other (see `decisions/ADR-0013-course-content-import.md`). The publication, ordering and validation rules below apply to both.

Administrative operations in the panel include:

- Creating courses.
- Editing course information.
- Creating and editing sections.
- Creating and editing lessons.
- Changing content ordering.
- Publishing, withdrawing and archiving content.
- Deleting content that was never published. `published_at` keeps when content was published for the first time, also after it was withdrawn.

Pictures for lessons are uploaded in the admin panel (section 4.10).

### 7.1 Publication Status

Courses and lessons must support publication availability.

Unpublished content must not be accessible through ordinary user-facing learning flows.

Courses and lessons use the states `DRAFT`, `PUBLISHED`, and `ARCHIVED`. Only `PUBLISHED` courses and lessons are available through ordinary user-facing learning flows. A lesson is not accessible if its parent course is not published. Sections do not have an independent publication state in the MVP; their availability follows the parent course.

### 7.2 Content Ordering

Courses, sections and lessons must support explicit ordering.

Ordering must not depend on database retrieval order.

Positions are not unique in the database: archived content keeps its position, which published content may use again.

### 7.3 Content Validation

Required content fields must be validated before content is stored, by the same rules for the files and for the panel. A published course has at least one published lesson.

Administrative operations must enforce server-side authorization.

## 8. Solve Records and Statistics

### 8.1 Solve Records as Source Data

Solve records are the source data for solve history and performance statistics.

The database must preserve the relationship between each solve and its owner.

### 8.2 Statistics Calculation

Statistics are derived from eligible solve records.

Every request calculates them from the persisted solves. No aggregate values are stored or cached, so none can go stale. The existing indexes on (`user_id`, `solved_at`) and (`session_id`, `solved_at`) serve these reads.

The amount of work is limited: PostgreSQL adds up the overview and the trend, and the averages read at most the newest 50,000 solves in parts of 1,000. With 10,000 solves in a session, the averages took about 200 ms and the other statistics about 30 ms on a development machine. Redis may be used for caching if that is not enough.

### 8.3 Data Consistency

When a solve is created, edited or deleted, affected statistics must reflect the updated dataset.

Derived statistics must be reproducible from the underlying eligible solve records and approved calculation rules.

Statistics formulas are implemented in the Statistics module and are derived from persisted solve records. The MVP exposes the personal best, the mean, and the current and best Single, Mo3, Ao5, Ao12, Ao25, Ao50 and Ao100, for all solves of a user or for one session. DNF is not treated as a numeric duration. The trimming, DNF and rounding rules are defined in section 6.1 of `../02-requirements/BUSINESS_RULES.md`. These rules do not change the underlying solve records.

## 9. Data Types and Storage Conventions

The following conventions apply:

- Timestamps must use a canonical storage format.
- User-facing date and time formatting must be handled according to the selected locale and timezone policy.
- Elapsed solve time is stored as integer milliseconds in a BIGINT column (`duration_ms`).
- Primary and foreign keys use UUID.
- Structured lesson content and user settings use JSONB with backend schema validation.
- Refresh-token values are stored only as cryptographic hashes in PostgreSQL.
- File contents must be stored in Object Storage, except the images of the courses in the repository, which are static files.
- PostgreSQL must store media metadata and references rather than binary file contents where possible.
- JSON fields should be used only where flexible structured data is justified.

Exact SQL column types and precision are to be finalized during implementation.

## 10. Database Migrations

Alembic is used to manage database schema changes.

Requirements:

- Every schema change must be represented by a versioned migration.
- Migrations must be reviewed before production deployment.
- Migrations must preserve existing data where required.
- Destructive changes must be handled carefully.
- Database schema changes must be reproducible across environments.

Manual production schema changes outside the migration process should be avoided.

## 10.1 Account and Session Data Lifecycle

Deleting an account deletes every row that references it. What an account no longer needs is deleted every night; the periods are in `AUTHENTICATION_AND_SECURITY.md`, section 14.1. The legal basis must be reviewed before production launch.

Refresh-token session records must be revocable immediately. Expired/revoked session cleanup must not remove evidence required to detect refresh-token reuse before the configured security retention window has elapsed.

## 11. Redis and Caching

Redis is used as a supporting cache.

It may store:

- Frequently accessed course data.
- Selected statistics results.
- Other temporary data where caching provides measurable benefits.

Redis must not become the source of truth for persistent entities.

Cache invalidation must be considered when underlying data changes.

## 12. Future Domain Extensions

The database design should allow future expansion without introducing unnecessary MVP complexity.

Potential future entities include:

- Exercise.
- TrainingSession.

These entities are not part of the initial MVP database scope unless explicitly approved later.

## 13. Open Database Decisions

The following decisions are resolved at the domain-design level. Remaining implementation or product details are explicitly listed as open items.

| Decision | Status |
|---|---|
| Primary key strategy | UUID v4 — decided |
| Account identity and uniqueness policy | Normalized, case-insensitive unique email — decided |
| Exact profile fields | Username, display name, avatar media reference, optional bio — proposed MVP schema |
| Exact MVP settings | Timer settings listed in `API_DESIGN.md`, section 5.2 — decided |
| Lesson content representation | Versioned structured JSONB content blocks — decided |
| Lesson completion conditions | Explicit completion action; `NOT_STARTED`, `IN_PROGRESS`, `COMPLETED` — decided |
| Course and lesson publication states | `DRAFT`, `PUBLISHED`, `ARCHIVED`; lesson availability also depends on parent course — decided |
| Solve duration storage precision | Integer milliseconds (`BIGINT`) — decided |
| Solve penalties and DNF representation | `NONE`, `PLUS_TWO`, `DNF` enum; raw duration preserved — decided |
| Solve metadata and session model | Optional scramble; every solve belongs to a `SolveSession`, and deleting a session deletes its solves — decided |
| Statistics formulas and inclusion rules | Statistics derived in Statistics module; formulas, DNF trimming and rounding in `BUSINESS_RULES.md`, section 6.1 — decided |
| Media upload and ownership model | Object Storage for files, PostgreSQL for metadata; an asset lives as long as something refers to it — decided |
| Data deletion and retention policies | Accounts are deleted with everything that references them; retention in `AUTHENTICATION_AND_SECURITY.md`, section 14.1 — decided |
| Exact role and permission model | `USER` and `ADMIN`; backend RBAC, no separate permission entity for MVP — decided |
| Refresh-token persistence and lifecycle | PostgreSQL hashed-token records, rotation and revocation — decided |
| Refresh-token transport | HttpOnly, `SameSite=Lax` cookie scoped to `/api/v1/auth`; `Secure` in production — decided in `AUTHENTICATION_AND_SECURITY.md` |

## 14. Related Documents

- `SYSTEM_ARCHITECTURE.md`
- `BACKEND_ARCHITECTURE.md`
- `API_DESIGN.md`
- `AUTHENTICATION_AND_SECURITY.md`
- `INFRASTRUCTURE_AND_DEVOPS.md`
- `README.md`