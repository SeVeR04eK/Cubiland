# Acceptance Criteria

## 1. Document Information

| Field | Value |
|---|---|
| Product | Cubiland |
| Phase | Requirements Engineering |
| Status | Updated Draft |
| Version | 0.2 |
| Last Updated | 2026-12-22 |
| Author | Andrii Severyn |

## 2. Purpose

This document defines observable conditions that must be satisfied for selected user stories and functional requirements to be accepted.

Criteria use a Given/When/Then style where practical. These criteria are initial and must be refined after unresolved business rules are approved.

## 3. Account and Authentication

### AC-ACC-01 — Successful registration
- **Given** a visitor provides valid registration information,
- **When** the visitor submits the registration form,
- **Then** the system creates one account and confirms the outcome.

### AC-ACC-02 — Invalid registration
- **Given** a visitor provides missing or invalid required information,
- **When** the visitor submits the registration form,
- **Then** the system does not create an account and identifies the fields that require correction.

### AC-ACC-03 — Existing account
- **Given** the registration information conflicts with an existing account under the approved uniqueness policy,
- **When** the visitor submits registration,
- **Then** the system does not create a duplicate account and presents a safe next step.

### AC-ACC-04 — Successful sign-in
- **Given** a registered user provides valid authentication credentials,
- **When** the user submits the sign-in request,
- **Then** the system establishes an authenticated session and provides access to permitted account features.

### AC-ACC-05 — Failed sign-in
- **Given** a user provides invalid credentials,
- **When** the user attempts to sign in,
- **Then** the system denies access and displays a non-sensitive error.

### AC-ACC-06 — Account data isolation
- **Given** two different authenticated users,
- **When** either user requests private profile, progress, or solve data,
- **Then** the system returns only data that the requesting user is authorised to access.

### AC-ACC-07 — Google account with a known address
- **Given** the confirmed address of an account is also that of a Google account that it is not connected with,
- **When** its owner chooses it to sign in,
- **Then** the system asks for the password of the account, and opens and connects it only with the right one.
- **But** if the address of the account was never confirmed, the account opens at once and its password is deleted.

## 4. Courses and Lessons

### AC-LRN-01 — Course catalogue visibility
- **Given** a user opens the learning area,
- **When** published courses are available to that user,
- **Then** the system displays those courses with their approved access status.

### AC-LRN-02 — Open an available lesson
- **Given** a user is entitled to access a published lesson,
- **When** the user selects that lesson,
- **Then** the system displays the lesson content.

### AC-LRN-03 — Restricted lesson
- **Given** a lesson requires an entitlement the user does not have,
- **When** the user attempts to open the lesson,
- **Then** the system denies the restricted content and displays the approved access explanation.

### AC-LRN-04 — Persist lesson progress
- **Given** an authenticated user completes a lesson according to its approved completion rule,
- **When** the completion is accepted,
- **Then** the system records the user's progress and displays the updated state.

### AC-LRN-05 — Resume learning
- **Given** a user has previously recorded course progress,
- **When** the user returns to that course,
- **Then** the system displays the persisted progress and the approved continuation option.

### AC-LRN-06 — Lesson order
- **Given** a user has not completed an earlier lesson of a course,
- **When** the user attempts to open or complete a later lesson,
- **Then** the system refuses it and shows which lesson to complete first.

## 5. Algorithms and Exercises

### AC-ALG-01 — Algorithm presentation
- **Given** an algorithm is published,
- **When** an entitled user opens it,
- **Then** the system displays the approved algorithm notation and associated metadata.

### AC-ALG-02 — Practice result
- **Given** an exercise is configured to track progress,
- **When** the user completes the exercise,
- **Then** the system records the result according to that exercise's approved scoring rules.

### AC-ALG-03 — Attempts at an algorithm
- **Given** a signed-in user has done the moves of a case with the clock running,
- **When** the attempt is saved, once or repeatedly with the same id,
- **Then** the system stores it once, and the newest attempts and the best time of the case include it.

Section 6.2 of `BUSINESS_RULES.md` defines the results of the drills, and section 6.3 the attempts at algorithms. Mastery criteria remain TBD until approved.

## 6. Timer and Solve Records

### AC-TMR-01 — Timer lifecycle
- **Given** the timer is ready,
- **When** the user starts and then stops the timer,
- **Then** the timer displays one completed elapsed-time result.

### AC-TMR-02 — Save a solve
- **Given** an authenticated user has a completed solve result,
- **When** the user saves the result,
- **Then** the system creates one solve record associated with that user.

### AC-TMR-03 — Solve history
- **Given** a user has saved solve records,
- **When** the user opens solve history,
- **Then** the system displays only records the user is authorised to view.

### AC-TMR-04 — Failed save
- **Given** a solve save operation cannot be completed,
- **When** the system reports the failure,
- **Then** it does not falsely indicate that the record was saved and provides a recoverable next step where possible.

### AC-TMR-05 — Edit or delete a solve
- **Given** a user is authorised to edit or delete their own solve record,
- **When** the user confirms the operation,
- **Then** the system applies the change and updates affected statistics.

### AC-TMR-06 — Record ownership
- **Given** a user attempts to modify another user's solve record,
- **When** the request is processed,
- **Then** the system rejects the operation.

### AC-TMR-07 — Timer without an account
- **Given** a visitor who has not signed in,
- **When** the visitor completes a solve,
- **Then** the timer shows the result, says that it is not saved and sends nothing to the API; after a reload the result is gone.

Scrambles are generated in the browser with cubing.js. Times are measured in whole milliseconds and shown to the hundredth, cut off rather than rounded. Scramble-specific criteria are TBD.

## 7. Statistics

### AC-STA-01 — Basic statistics
- **Given** a user has eligible solve records,
- **When** the user opens statistics,
- **Then** the system displays the approved statistics calculated from the defined record set.

### AC-STA-02 — Empty history
- **Given** a user has no eligible solve records,
- **When** the user opens statistics,
- **Then** the system displays an appropriate empty state rather than misleading numerical results.

### AC-STA-03 — Statistics after record change
- **Given** a solve record included in a statistic is edited or deleted,
- **When** the operation succeeds,
- **Then** affected statistics reflect the updated eligible records.

### AC-STA-04 — Premium-restricted statistics
- **Given** a statistic requires Premium,
- **When** a user without the required entitlement requests it,
- **Then** the system does not disclose the restricted result and displays the approved access state.

### AC-STA-05 — Averages
- **Given** a user has too few solves for an average, or more DNFs in it than allowed,
- **When** the average is calculated,
- **Then** it has no value in the first case and is a DNF in the second.

## 8. Stars, Achievements, and Currency

**Decision confirmed 2026-11-22:** Stars, achievements, progression levels, and in-game currency are explicitly excluded from the MVP. They are built since 2026-12-26.

### AC-GAM-01 — Separate balances
- **Given** a user has stars and in-game currency,
- **When** the user views progression or economy information,
- **Then** the system presents stars and currency as distinct values and does not allow stars to be spent as currency.

### AC-GAM-02 — Eligible star award
- **Given** an event satisfies an approved star-award rule,
- **When** the event is processed,
- **Then** the system records the applicable star award according to that rule.

### AC-GAM-03 — Achievement award idempotency
- **Given** a one-time achievement has already been awarded to a user,
- **When** the same achievement event is processed again,
- **Then** the system does not grant the achievement or its one-time reward again.

### AC-GAM-04 — Currency reward
- **Given** a user completes an event with an approved currency reward,
- **When** the event is accepted,
- **Then** the system credits the configured currency amount and records the transaction.

### AC-GAM-05 — No unapproved reward
- **Given** an event does not satisfy an approved reward rule,
- **When** it is processed,
- **Then** the system does not grant stars, achievements, or currency for that event.

### AC-GAM-06 — Duplicate event
- **Given** a reward event has already been processed,
- **When** the same event is delivered again,
- **Then** the system does not duplicate its one-time rewards.

### AC-GAM-07 — Deleted solve
- **Given** a solve has brought an achievement,
- **When** the user deletes the solve,
- **Then** the achievement and its stars stay.

### AC-GAM-08 — Next achievement
- **Given** the user has 87 saved solves,
- **When** they open their profile,
- **Then** "Century" is among the next achievements, with 87 of 100 solves.

The conditions and stars are defined in [BUSINESS_RULES.md](BUSINESS_RULES.md), sections 7 and 9, and the coins in section 8.

## 9. Cosmetic Shop

**Decision confirmed 2026-11-22:** The cosmetic shop is explicitly excluded from the MVP. It is built since 2026-12-26.

### AC-SHP-01 — Sufficient balance purchase
- **Given** an item is available and the user has sufficient currency,
- **When** the purchase succeeds,
- **Then** the configured currency amount is deducted and the item is granted.

### AC-SHP-02 — Insufficient balance
- **Given** the user's balance is below the item price,
- **When** the user attempts to purchase the item,
- **Then** the system rejects the purchase and does not deduct currency.

### AC-SHP-03 — Unavailable item
- **Given** an item is unavailable,
- **When** the user attempts to purchase it,
- **Then** the system rejects the purchase and does not deduct currency.

### AC-SHP-04 — Purchase consistency
- **Given** a purchase operation fails,
- **When** the system completes failure handling,
- **Then** the user is not left charged without the item being granted.

### AC-SHP-05 — Cosmetic-only effect
- **Given** a user owns and equips a shop item,
- **When** the item is applied,
- **Then** it changes only its approved cosmetic presentation and does not alter gameplay outcomes.

### AC-SHP-06 — Too few coins
- **Given** the user has 120 coins and the Bright sticker set costs 150,
- **When** they want to buy it,
- **Then** the page says that 30 coins are missing and that two finished lessons are enough, and leads to the next lesson.

### AC-SHP-07 — Bought twice at the same time
- **Given** the shop is open in two tabs and the user buys an item in one,
- **When** they buy it in the other,
- **Then** no coins are deducted, and the page says that the item is already theirs.

### AC-SHP-08 — Trying an item
- **Given** the user does not own the Night mat,
- **When** they try it on the timer,
- **Then** the timer shows it until they leave the page, and what they have in use does not change.

### AC-SHP-09 — Signed out
- **Given** the user has the Moss mat in use,
- **When** they sign out,
- **Then** the app has its first look again, and Moss is back when they sign in on any device.

## 10. Premium Entitlements

Premium is not part of the MVP. It is ready since 2026-12-26 and switched off. As long as it is off, everything is free.

### AC-PRE-01 — Active Premium access
- **Given** a user has a valid active Premium entitlement,
- **When** the user requests a Premium resource,
- **Then** the system grants access.

### AC-PRE-02 — No Premium entitlement
- **Given** a user does not have the required Premium entitlement,
- **When** the user requests a Premium resource,
- **Then** the system denies access and presents the approved upgrade or access information.

### AC-PRE-03 — Expired entitlement
- **Given** a Premium entitlement has expired according to the trusted entitlement source,
- **When** the system evaluates access,
- **Then** the courses that need Premium, the months and two of the weekly challenges are locked again, and nothing that the user has saved or earned is deleted.

### AC-PRE-04 — A cancelled subscription
- **Given** a user has paid for a year and cancels after a month,
- **When** they open the account page,
- **Then** it says until when they have Premium, and they have it until then.

### AC-PRE-05 — Premium that is switched off
- **Given** Premium is switched off,
- **When** anyone opens `/premium` or asks for a lesson, a challenge or the months,
- **Then** the page does not exist, and nothing is locked.

### AC-PRE-06 — A course that needs Premium
- **Given** Premium is switched on, a course needs it and a user does not have it,
- **When** they open the course and choose a lesson,
- **Then** they see what the course teaches, and a question leads them to Premium in place of the lesson.

### AC-PRE-07 — The video of a lesson
- **Given** a lesson with moves is open to a user,
- **When** they choose to watch it,
- **Then** the cube does the moves of the lesson with its text as captions, or, if Premium is on and they do not have it, the page leads them to Premium and back to the text.

## 11. Administration

**Decision confirmed 2026-12-22:** The admin panel is explicitly excluded from the MVP. It was added after it.

### AC-ADM-01 — Authorised content management
- **Given** an administrator has the required permission,
- **When** the administrator creates or updates content with valid required fields,
- **Then** the system saves the content in the appropriate state.

### AC-ADM-02 — Unauthorised administration
- **Given** a user does not have the required administrative permission,
- **When** the user attempts an administrative operation,
- **Then** the system rejects the operation.

### AC-ADM-03 — Publishing validation
- **Given** content is missing required publication fields,
- **When** an administrator attempts to publish it,
- **Then** the system prevents publication and identifies the missing requirements.

### AC-ADM-04 — Withdrawing content
- **Given** learners have progress in a published course,
- **When** an administrator takes the course offline,
- **Then** nobody can open it, and the progress is there again once it is published again.

### AC-ADM-05 — Two administrators
- **Given** two administrators have opened the same lesson and one of them has saved it,
- **When** the other one saves,
- **Then** the system does not store the second text, says why, and keeps it on the page.

## 12. Cross-Cutting Acceptance Criteria

- User-facing success messages must be shown only after the relevant operation has succeeded.
- Failed operations must not leave inconsistent currency, item ownership, or solve/statistics state.
- Protected resources must be inaccessible through direct requests when the user lacks permission.
- Empty states, loading states, and recoverable error states must be defined for each major user journey.
- Critical flows must be tested on the supported browsers and device classes.

## 13. Criteria Requiring Further Definition

The following cannot be finalised until business rules are approved:
- Exact course completion conditions.
- **Decision confirmed 2026-11-22:** CFOP and Full CFOP are excluded from MVP.
- Algorithm exercise scoring and mastery.
- Timer precision, penalties, DNF, and scramble behaviour.
- **Decided 2026-12-26:** Star thresholds, levels and the achievement catalogue are defined in [BUSINESS_RULES.md](BUSINESS_RULES.md), sections 7 and 9.
- **Decided 2026-12-26:** Coin amounts, the items of the shop and their prices are defined in [BUSINESS_RULES.md](BUSINESS_RULES.md), sections 8 and 10.
- **Decision confirmed 2026-12-26:** The Free/Premium feature matrix and the subscription lifecycle are defined in `BUSINESS_RULES.md`, section 11.
- Challenge and competition scoring, eligibility, and anti-cheat rules.
- Community moderation and reporting outcomes.
- **Decided 2026-12-27:** The rules of lesson reminders are defined in [BUSINESS_RULES.md](BUSINESS_RULES.md), section 14.

**Document status:** Initial Draft.
