# Functional Requirements

## 1. Document Information

| Field | Value |
|---|---|
| Product | Cubiland |
| Phase | Requirements Engineering |
| Status | Updated Draft |
| Version | 0.2 |

## 2. Purpose

This document defines observable system capabilities and expected behaviour. Requirements are written to be testable where possible. Values and policies not yet decided are marked TBD.

Requirement priority:
- **MUST:** required for the agreed release or system integrity.
- **SHOULD:** important, but may be scheduled later.
- **COULD:** optional capability.
- **TBD:** priority or release assignment is unresolved.

## 3. Account and Authentication

| ID | Requirement | Priority |
|---|---|---|
| FR-ACC-001 | The system MUST allow a visitor to register an account using the approved registration method. | MUST |
| FR-ACC-002 | The system MUST validate registration input before creating an account. | MUST |
| FR-ACC-003 | The system MUST prevent duplicate accounts according to the approved account-identity policy. | MUST |
| FR-ACC-004 | The system MUST allow registered users to authenticate using supported credentials or identity providers. | MUST |
| FR-ACC-005 | The system MUST provide a secure sign-out operation that invalidates or terminates the applicable session. | MUST |
| FR-ACC-006 | The system SHOULD provide an account-recovery process. | SHOULD |
| FR-ACC-007 | The system MUST associate user-owned data with the authenticated account. | MUST |
| FR-ACC-008 | The system MUST enforce authorisation before returning or modifying protected account data. | MUST |
| FR-ACC-009 | The system MUST support account/profile updates for approved editable fields. | MUST |
| FR-ACC-010 | The system MUST let users delete their account with everything that belongs to it. | MUST |
| FR-ACC-011 | The system MUST let users download the data that is kept about them. | MUST |
| FR-ACC-012 | The system SHOULD let users sign in and register with a Google account, and connect and disconnect one. | SHOULD |

Registration fields (email, password, username, optional display name), mandatory email verification, email-or-username sign-in, session duration, and password-reset recovery are decided for the MVP in `../04-architecture/AUTHENTICATION_AND_SECURITY.md` and `../04-architecture/API_DESIGN.md`. Google is the only external identity provider.

## 4. Profile and Settings

| ID | Requirement | Priority |
|---|---|---|
| FR-PRF-001 | The system MUST provide an authenticated user with access to their profile. | MUST |
| FR-PRF-002 | The system MUST allow users to update approved profile fields. | MUST |
| FR-PRF-003 | The system MUST validate profile changes before persistence. | MUST |
| FR-PRF-004 | The system SHOULD allow users to upload, crop and remove their own profile picture. | SHOULD |
| FR-PRF-005 | The system SHOULD allow users to make their profile public, and MUST keep it private until they do. | SHOULD |
| FR-SET-001 | The system MUST provide settings for preferences approved for the relevant release. | TBD |
| FR-SET-002 | The system SHOULD let users choose the language once there are several, and keep that choice for every device on which the user signs in. | SHOULD |
| FR-SET-003 | The system MUST enforce privacy and visibility preferences where such preferences are offered. | MUST |
| FR-SET-004 | The system SHOULD have a light and a dark theme, follow the device until the user chooses one, and keep that choice for every device on which the user signs in. | SHOULD |

What a public profile shows is defined in [BUSINESS_RULES.md](BUSINESS_RULES.md), BR-ACC-003.

## 5. Courses and Lessons

| ID | Requirement | Priority |
|---|---|---|
| FR-LRN-001 | The system MUST present the published beginner 3×3×3 course to users entitled to access it. | MUST |
| FR-LRN-002 | The system MUST represent a course as an ordered collection of learning units or lessons. | MUST |
| FR-LRN-003 | The system MUST display course structure and the user's recorded progress. | MUST |
| FR-LRN-004 | The system MUST allow an entitled user to open an available lesson. | MUST |
| FR-LRN-005 | The system MUST persist lesson progress for an authenticated user. | MUST |
| FR-LRN-006 | The system SHOULD allow a user to resume a course using persisted progress. | SHOULD |
| FR-LRN-007 | The system MUST prevent access to unpublished content through normal user-facing routes. | MUST |
| FR-LRN-008 | The system MUST check entitlement before serving Premium-restricted content. | MUST |
| FR-LRN-009 | The system SHOULD let entitled users watch a lesson with moves as a video, which they can pause, slow down and use with the keyboard. | SHOULD (Post-MVP) |
| FR-LRN-010 | The system MAY support additional solving methods and puzzles in later releases. The timer does so already (FR-TMR-019). | TBD |

Lessons are completed one by one (BR-LRN-004). The content schema is in [`backend/content/README.md`](../../backend/content/README.md), and what the courses about CFOP teach in BR-LRN-008 and BR-LRN-009.

## 6. Algorithms and Exercises

| ID | Requirement | Priority |
|---|---|---|
| FR-ALG-001 | The system SHOULD provide an algorithm catalogue for supported methods and categories. | SHOULD |
| FR-ALG-002 | Each published algorithm MUST include its approved notation representation. | SHOULD |
| FR-ALG-003 | The system SHOULD provide an explanation or learning resource for an algorithm where content is available. | SHOULD |
| FR-ALG-004 | The system SHOULD provide algorithm practice exercises. | SHOULD |
| FR-ALG-005 | The system MUST record exercise outcomes when the exercise is defined as progress-tracked. | TBD |
| FR-ALG-006 | The system MUST check access entitlement for restricted algorithm content or exercises. | MUST |

Supported notation, algorithm metadata, practice modes, and mastery calculation are TBD.

## 7. Timer and Solve Records

| ID | Requirement | Priority |
|---|---|---|
| FR-TMR-001 | The system MUST provide a timer capable of measuring a solve duration. | MUST |
| FR-TMR-002 | The timer MUST expose clearly defined ready, running, and stopped states. | MUST |
| FR-TMR-003 | The system MUST display the result of a completed timing attempt. | MUST |
| FR-TMR-004 | The system MUST allow a completed solve to be saved to the authenticated user's history. | MUST |
| FR-TMR-005 | A saved solve MUST have a unique record identifier and an association with its owner. | MUST |
| FR-TMR-006 | A solve record MUST store the duration and the timestamp needed for history and statistics. | MUST |
| FR-TMR-007 | The system SHOULD store additional solve metadata when supported by the approved timer rules. | TBD |
| FR-TMR-008 | The system SHOULD allow an authorised user to edit or delete their own solve record. | SHOULD |
| FR-TMR-009 | The system MUST prevent users from modifying another user's solve records. | MUST |
| FR-TMR-010 | The system MUST ensure that changes to solve records are reflected in dependent statistics. | MUST |
| FR-TMR-011 | The system MUST provide a recoverable response when saving a solve fails. | MUST |
| FR-TMR-012 | The system MUST let a visitor use the timer without saving their solves, and MUST say that they are not saved. | MUST |
| FR-TMR-013 | The system SHOULD let a user type in a time that was measured somewhere else, and to show how it reads the time before it is saved. | SHOULD |
| FR-TMR-014 | The system SHOULD let a user save their solves as a file for a spreadsheet and as one for csTimer. | SHOULD |
| FR-TMR-015 | The system SHOULD let a user import their solves from the file that csTimer exports. | SHOULD |
| FR-TMR-016 | The system SHOULD let a user put solve sessions into folders. | SHOULD |
| FR-TMR-017 | The system SHOULD let a user write a note and the moves of the solution to a solve, and SHOULD show the cube after each step of the solution. | SHOULD |
| FR-TMR-018 | The system SHOULD let a user time each step of a solve, and SHOULD show how long the steps take on average. | SHOULD |
| FR-TMR-019 | The system SHOULD let a user time the 2×2×2 and the 4×4×4, each with scrambles of its own. | SHOULD |
| FR-TMR-020 | The system SHOULD let a user who was signed in before use the timer without a connection, and MUST save these solves once they are connected and signed in. | SHOULD |
| FR-TMR-021 | The system COULD let a user connect a timer or a cube with Bluetooth, which then starts and stops the clock. | COULD |

Timing precision (integer milliseconds), penalties (`NONE`, `PLUS_TWO`, `DNF`), inspection settings, and optional scrambles are decided in `../04-architecture/DOMAIN_AND_DATABASE.md` and `../04-architecture/API_DESIGN.md`. Scrambles are generated in the browser with cubing.js (see `../04-architecture/SYSTEM_ARCHITECTURE.md`). Timer input methods are described in [USER_FLOWS.md](USER_FLOWS.md), section 9. Without a connection, only the timer works; whether lessons and statistics follow remains TBD.

## 8. Statistics and Analysis

| ID | Requirement | Priority |
|---|---|---|
| FR-STA-001 | The system MUST provide a solve-history view for the authenticated user. | MUST |
| FR-STA-002 | The system MUST calculate approved basic statistics from the applicable solve records. | MUST |
| FR-STA-003 | The system MUST define which records are included or excluded from each statistic. | MUST |
| FR-STA-004 | The system SHOULD support filtering by approved time range or session. | SHOULD |
| FR-STA-005 | The system SHOULD present performance trends over time. | SHOULD |
| FR-STA-006 | The system MUST apply entitlement checks to Premium-restricted statistics. | MUST |
| FR-STA-007 | The system MUST update or recalculate affected statistics after a solve record is created, edited, or deleted. | MUST |
| FR-STA-008 | The system SHOULD let a user set goals for their times and for the number of solves each day, and SHOULD show how far each one is. | SHOULD |
| FR-STA-009 | The system SHOULD compare the solves of each month, to show changes that take longer than the last solves. | SHOULD |
| FR-STA-010 | The system SHOULD let a user share a solve, a best average or a competition result as a picture. | SHOULD |
| FR-STA-011 | The system MUST NOT mix the times of different cubes in a statistic, a record or a ranking. | MUST |

The statistics are the personal best, the mean, the current and best Single, Mo3, Ao5, Ao12, Ao25, Ao50 and Ao100, and the solve times over time. They cover all solves or one session; the current and best results cover at most the newest 50,000 of them. The formulas, this limit and the treatment of penalties are defined in [BUSINESS_RULES.md](BUSINESS_RULES.md), section 6.1. Filtering by a time range and the Free/Premium split are TBD.

## 9. Progression, Stars, and Achievements

**Decision confirmed 2026-11-22:** Stars, achievements, progression levels, and leaderboards are explicitly excluded from the MVP. Stars, achievements, levels and coins are built since 2026-12-26; the requirements about leaderboards are retained for future phase planning.

| ID | Requirement | Priority |
|---|---|---|
| FR-GAM-001 | The system MUST maintain stars separately from spendable in-game currency. | TBD (Post-MVP) |
| FR-GAM-002 | The system MUST award stars only when an approved star-award rule is satisfied. | TBD (Post-MVP) |
| FR-GAM-003 | The system SHOULD provide an achievement catalogue and user achievement status. | TBD (Post-MVP) |
| FR-GAM-004 | The system MUST prevent the same one-time achievement reward from being granted more than once. | TBD (Post-MVP) |
| FR-GAM-005 | The system MUST maintain a separate in-game currency balance for each eligible user. | TBD (Post-MVP) |
| FR-GAM-006 | The system MUST record currency grants and deductions as traceable transactions. | TBD (Post-MVP) |
| FR-GAM-007 | The system MUST grant currency only for approved reward events. | TBD (Post-MVP) |
| FR-GAM-008 | The system SHOULD display user progression level and relevant progress. | TBD (Post-MVP) |
| FR-GAM-009 | The system MUST apply approved leaderboard eligibility and ranking rules when displaying rankings. | MUST |
| FR-GAM-010 | The system MUST prevent cosmetic purchases from changing gameplay outcomes or competitive performance. | TBD (Post-MVP) |

The achievements, their stars and the levels are defined in [BUSINESS_RULES.md](BUSINESS_RULES.md), sections 7 and 9, and the coins in section 8. The rules of the leaderboards are in section 12.

## 10. Cosmetic Shop

**Decision confirmed 2026-11-22:** The cosmetic shop is explicitly excluded from the MVP. It is built since 2026-12-26.

| ID | Requirement | Priority |
|---|---|---|
| FR-SHP-001 | The system COULD display a catalogue of available cosmetic items. | TBD (Post-MVP) |
| FR-SHP-002 | The system COULD display item price, availability, and ownership state. | TBD (Post-MVP) |
| FR-SHP-003 | The system MUST verify sufficient currency before completing a currency purchase. | TBD (Post-MVP) |
| FR-SHP-004 | The system MUST deduct currency and grant the purchased item atomically or provide equivalent transactional guarantees. | TBD (Post-MVP) |
| FR-SHP-005 | The system MUST prevent duplicate ownership or duplicate charging where items are non-repeatable. | TBD (Post-MVP) |
| FR-SHP-006 | The system MUST prevent a purchase if the item is unavailable or the balance is insufficient. | TBD (Post-MVP) |
| FR-SHP-007 | The system SHOULD allow a user to equip or apply owned cosmetics where applicable. | TBD (Post-MVP) |
| FR-SHP-008 | The system MUST restrict shop items to cosmetic effects under the current product principle. | TBD (Post-MVP) |

The items, their prices and the rules for using them are defined in [BUSINESS_RULES.md](BUSINESS_RULES.md), section 10.

## 11. Challenges, Competitions, and Community

| ID | Requirement | Priority |
|---|---|---|
| FR-CHL-001 | The system SHOULD display the challenges of the week and their rules to everyone. | SHOULD |
| FR-CHL-002 | The system SHOULD show users their progress in the challenges and reward completed ones with coins. | SHOULD |
| FR-CMP-001 | The system SHOULD hold a competition every week with the same scrambles for everyone, and publish its results. | SHOULD |
| FR-CMP-002 | The system SHOULD provide leaderboards for the best times and the stars. | SHOULD |
| FR-COM-001 | The system COULD let users write to each other in public rooms, once this is switched on. | COULD |
| FR-COM-002 | If community features are released, the system MUST provide an approved moderation and reporting mechanism. | MUST |
| FR-COM-003 | The system SHOULD allow users to become friends, by a request or by an invitation link, and to compare their best times. | SHOULD |
| FR-COM-004 | The system MUST allow users to delete their own messages and to report those of others. | MUST |

The rules of the challenges, the competitions and the leaderboards are defined in [BUSINESS_RULES.md](BUSINESS_RULES.md), section 12, and reports and moderation are defined in [BUSINESS_RULES.md](BUSINESS_RULES.md), section 13.

## 12. Content Discovery and Localisation

| ID | Requirement | Priority |
|---|---|---|
| FR-DIS-001 | The system COULD display a Scramble of the Day: the official scramble of a famous solve, the same for everyone. | COULD |
| FR-DIS-002 | The system COULD publish speedcubing news for everyone to read. Each names its source, unless it is about Cubiland itself. | COULD |
| FR-I18N-001 | The system COULD show its interface and send its emails in other languages than English. | COULD |
| FR-I18N-002 | The system MUST offer a language only when all texts of the interface and the emails are translated. | MUST |
| FR-I18N-003 | The system SHOULD choose the language of the browser until the user chooses one, and English if there is no translation into it. | SHOULD |
| FR-I18N-004 | Lessons, algorithms, news and the admin panel stay in English. The system SHOULD say so where the language is chosen. | SHOULD |

How the interface is translated is described in [ADR-0020](../04-architecture/decisions/ADR-0020-translated-interface.md). Which languages follow English, content sources and the editorial process are TBD.

## 13. Premium and Entitlements

Premium is not part of the MVP. It is ready since 2026-12-26 and switched off. As long as it is off, everything is free. The rules are in [BUSINESS_RULES.md](BUSINESS_RULES.md), section 11.

| ID | Requirement | Priority |
|---|---|---|
| FR-PRE-001 | The system MUST represent whether an account has an active Premium entitlement. | MUST (Post-MVP) |
| FR-PRE-002 | The system MUST check entitlement before granting access to Premium-restricted resources. | MUST (Post-MVP) |
| FR-PRE-003 | The system MUST distinguish Free access from Premium access according to an approved feature matrix. | MUST (Post-MVP) |
| FR-PRE-004 | The system MUST update entitlement state based on trusted subscription status information. | MUST (Post-MVP) |
| FR-PRE-005 | The system MUST handle entitlement expiration or cancellation according to an approved policy. | MUST (Post-MVP) |
| FR-PRE-006 | The system SHOULD explain the access requirement when a user attempts to open Premium-restricted content. | SHOULD (Post-MVP) |
| FR-PRE-007 | The system MUST let users pay, change how they pay and cancel only on the pages of the payment service, and MUST NOT receive the number of a card. | MUST (Post-MVP) |

Refunds, taxes and regional rules are TBD.

## 14. Administration and Content Management

**Decision confirmed 2026-12-22:** The admin panel is explicitly excluded from the MVP. It was added after it, for the content of the courses. The files in the repository remain the source of a course until it is changed in the panel (see `../04-architecture/decisions/ADR-0013-course-content-import.md`).

| ID | Requirement | Priority |
|---|---|---|
| FR-ADM-001 | The system MUST restrict administrative functions to authorised administrators. | MUST |
| FR-ADM-002 | The system MUST support creation and editing of approved learning content. | MUST |
| FR-ADM-003 | The system MUST support publishing and unpublishing content. | MUST |
| FR-ADM-004 | The system MUST validate required content fields before publication. | MUST |
| FR-ADM-005 | The system SHOULD record relevant administrative changes for audit purposes. | SHOULD |
| FR-ADM-006 | The system SHOULD support management of algorithms and exercises. | TBD (Post-MVP) |
| FR-ADM-007 | The system MUST enforce role-based permissions for administrative actions. | MUST |
| FR-ADM-008 | The system MUST show a lesson to the administrator as readers will see it, before it is saved. | MUST |
| FR-ADM-009 | The system MUST NOT delete a course, a section or a lesson that was ever published, and MUST NOT let one administrator overwrite the text of another unnoticed. | MUST |
| FR-ADM-010 | The system SHOULD show administrators how many people visit the site, what they open, and where they come from. | SHOULD |
| FR-ADM-011 | The system SHOULD allow administrators to upload pictures for lessons. | SHOULD |
| FR-ADM-012 | The system MUST allow administrators to read reports about profiles and messages, to delete a message, and to hide a profile and show it again. | MUST |
| FR-ADM-013 | The system SHOULD allow administrators to write, preview, publish, withdraw and delete news. | SHOULD |

There is one role, `ADMIN`, which is given with a command on the server. Changes are recorded in the log of the application. An approval by a second person, and the management of algorithms and exercises, are TBD.

## 15. Notifications and Reminders

An email can remind users of their next lesson. The rules are BR-CNT-003 to BR-CNT-005 in [BUSINESS_RULES.md](BUSINESS_RULES.md).

| ID | Requirement | Priority |
|---|---|---|
| FR-NOT-001 | The system SHOULD remind users who have turned it on of their next lesson, on the days and at the time that they have chosen. | SHOULD |
| FR-NOT-002 | Users MUST be able to change and turn off the reminders on their account page, and to turn them off from every reminder without signing in. | MUST |

Other notifications, such as those about friends or challenges, and other channels than email are TBD.

## 16. Cross-Cutting Functional Requirements

- All user-owned resources MUST be scoped to the correct owner.
- Protected operations MUST enforce authorisation on the server side.
- Reward and purchase operations MUST be safe against duplicate processing.
- The system MUST provide clear success and failure outcomes for user-initiated operations.
- The system MUST preserve data consistency between source records and derived statistics.
- The system MUST not grant gameplay advantages through cosmetic shop purchases.

## 17. Requirement Traceability

Requirements map to user stories by functional area:
- Account: `US-ACC-*`
- Profile/settings: `US-ACC-*`
- Learning: `US-LRN-*`
- Algorithms: `US-ALG-*`
- Timer/solves: `US-TMR-*`
- Statistics: `US-STA-*`
- Gamification: `US-GAM-*`
- Shop: `US-SHP-*`
- Challenges/competitions/community: `US-CHL-*`, `US-CMP-*`, `US-COM-*`
- Discovery/localisation: `US-DIS-*`, `US-I18N-*`
- Premium: `US-PRE-*`
- Administration: `US-ADM-*`

**Document status:** Initial Draft.
