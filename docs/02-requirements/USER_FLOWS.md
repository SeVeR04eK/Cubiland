# User Flows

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

This document describes high-level user journeys and system responses. It is intended to align product behaviour before detailed UI/UX design and implementation.

Flows are conceptual. Screen layouts, exact navigation patterns, validation copy, and edge-case policies remain subject to design and requirements review.

## 3. Actors

- **Visitor:** a person who has not signed in.
- **Registered user:** an authenticated user.
- **Premium user:** a registered user with an active Premium entitlement.
- **Administrator:** an authorised platform operator; detailed permissions are TBD.
- **Cubiland system:** application services that validate input, persist data, calculate results, and enforce product rules.

## 4. Flow: Registration and First Access

**Goal:** allow a visitor to create an account and enter Cubiland.

1. Visitor opens Cubiland.
2. System shows the start page: what Cubiland offers, the first course, the timer, signing in and registration.
3. Visitor chooses registration.
4. Visitor provides the required registration information.
5. System validates the input and checks account-creation constraints.
6. If valid, the system creates an unverified account and sends a verification email; no authenticated session is established yet.
7. User opens the emailed `/verify-email` link and the system verifies the account.
8. User signs in (see Section 5); sign-in is rejected until the email is verified.
9. System presents the initial profile or onboarding experience.
10. User proceeds to select a learning path or explore available content.

**Alternative paths**
- Invalid input: show field-level validation and allow correction.
- Account already exists: offer sign-in or account-recovery route.
- Registration service unavailable: preserve recoverable input where safe and explain that registration could not be completed.

## 5. Flow: Sign-In and Account Recovery

**Sign-in**
1. User opens sign-in.
2. User provides credentials or another approved authentication method.
3. System validates credentials.
4. On success, system establishes a session and opens the page the user came from. By default this is the Overview, which shows the course to continue, the best results, the solves of today, the learning streak and the newest solves.
5. On failure, system displays a non-sensitive error and permits retry.

**Sign-in with Google**
1. User chooses "Continue with Google" and an account at Google.
2. System opens the account that is connected with it.
3. A new user chooses a username first. If the address belongs to an account already, its password is asked for once. An account whose address was never confirmed opens without it, and the password is deleted.
4. If the user cancels at Google, the page from which they came opens again.

**Account recovery**
1. User requests account recovery.
2. System requests the minimum required account identifier.
3. System sends or initiates the approved recovery mechanism.
4. User completes the verification and reset process.
5. System confirms the result.

Sign-in uses email or username with a password; verification, session policy, and the emailed `/reset-password` recovery link are decided in `../04-architecture/AUTHENTICATION_AND_SECURITY.md`. Google is the only external identity provider (BR-ACC-008).

## 6. Flow: Select a Learning Path

1. Authenticated user opens the learning area.
2. System displays available courses or learning paths.
3. User reviews course description, skill level, and access status.
4. User selects a course.
5. System opens the course overview and indicates progress.
6. User starts an available lesson.

**Alternative paths**
- Course requires Premium, which is switched on and which the user does not have: the list says so, and the course shows its lessons as locked. A locked lesson and the button of the course lead to Premium.
- Course is unavailable or unpublished: do not allow the user to start it.
- User has existing progress: resuming opens the first lesson that is not completed; the course overview shows the state of every lesson.

## 7. Flow: Complete a Lesson

1. User opens a lesson within a course.
2. System presents lesson content and learning objectives.
3. User studies the content.
4. User completes any embedded demonstration or exercise, if present. A lesson with moves can also be watched as a video (BR-LRN-010).
5. User submits the lesson completion action or meets the defined completion condition.
6. System records progress.
7. System displays the next recommended step or returns the user to the course.

The completion rule and the stored progress are defined in `../04-architecture/DOMAIN_AND_DATABASE.md`. Lessons are completed one by one: the next lesson opens once the one before it is completed (BR-LRN-004). Completing a lesson again changes nothing. Content formats are TBD.

## 8. Flow: Learn and Practise an Algorithm

1. User opens the algorithm learning area or an algorithm from a lesson.
2. System displays the algorithm, notation, and related explanation.
3. User studies the algorithm.
4. User starts an available practice mode.
5. System presents the practice task.
6. User performs the required action or marks the attempt complete.
7. System records the practice result if supported by the selected exercise.
8. User repeats the exercise or returns to the lesson.

Algorithm notation conventions, practice modes, attempt scoring, and mastery rules are TBD.

## 9. Flow: Timer and Solve Recording

1. User opens the timer.
2. System displays the timer in its ready state.
3. User starts the timer using an approved input method.
4. User stops the timer when the solve is complete.
5. System displays the solve time.
6. System saves the solve record according to the approved save policy.
7. User may inspect, edit, or delete the record where permitted.
8. System updates relevant statistics after a valid record is saved.

**Alternative paths**
- User has no account: the timer works, but the solves stay in the open page and are gone after a reload. The page says so and offers to sign in.
- User cancels or abandons a solve: exact handling TBD.
- User records a penalty: stored as `NONE`, `PLUS_TWO`, or `DNF` alongside the raw duration. Invalid-solve handling is TBD.
- Save fails: system informs the user, keeps the result in the browser and saves it on request, with the next solve or on the next visit.
- There is no connection: whoever was signed in before opens the timer all the same. The solves wait in the browser and are saved once the user is connected and signed in. All other pages need a connection.
- User measures with another timer: the user types the time in the place of the clock. The device remembers this choice.
- User has a timer or a cube with Bluetooth: the user connects it once per visit. The timer starts and stops the clock; the cube does so with its first turn and when it is solved. If the connection is lost, the page says so and the usual controls work again.
- User groups solves: every solve goes into the chosen session. The user can create, rename and delete sessions; deleting one deletes its solves. A new session is for the 2×2×2, the 3×3×3 or the 4×4×4, and the timer shows scrambles for the cube of the chosen one. Sessions can be put into folders.
- User edits or deletes a solve: statistics must be recalculated or updated consistently.

Penalties, inspection settings, and millisecond precision are decided in the architecture documents. Scrambles are generated in the browser with cubing.js. The timer is started by holding the spacebar or the touch screen for 0.3 seconds and releasing it, and is stopped by any key, a touch or a click. Signed-in users can change this in the settings, and can turn on an inspection: a first press or tap starts it, and it can be cancelled until the solve starts. From the hold, or from the start of the inspection, until the stop only the clock is shown, in the middle of the screen, during the inspection together with its alerts, a hint and the cancel button. Solve validation remains TBD.

## 10. Flow: Review Solve History and Statistics

1. User opens solve history or statistics.
2. System retrieves the user's permitted solve records.
3. System displays records and available summaries.
4. User applies available filters or selects a time range.
5. System updates the displayed results.
6. User reviews trends and returns to training.

The solve history needs an account. It opens with the session that is current in the timer, newest solve first, and can show another session or all of them with the same cube. A solve opens with its result, measured time, date, session and scramble. There the user can set or remove its penalty, write a note and the moves of the solution, or delete it after a confirmation; nothing else about a solve can be changed. A solve that is no DNF can also be shared as a picture with its time, scramble and date. The picture is made in the browser and never names the user.

The available statistics, their formulas and the limit for very long histories are defined in section 6.1 of [BUSINESS_RULES.md](BUSINESS_RULES.md). They cover all solves with one cube or one session. Filtering by a time range is TBD. Once Premium is switched on, comparing the months belongs to it. Statistics must be calculated from the applicable valid solve records and clearly identify the selected scope.

The Performance page covers the saved solves of all sessions with one cube; each best average there comes from one session. The user can open the solves of a best average, with their session and the ones that are left out. The fastest saved solve is marked as the personal best there, in the solve history and in the solve details. The timer shows the current and best averages of the chosen session and marks the personal best of all solves with the same cube. There, solves that are not saved yet count as well, and so do those of a visitor, so that the numbers match the solves on the screen.

## 11. Flow: Progression, Stars, and Achievements

**Decision confirmed 2026-11-22:** Stars, achievements, progression levels, and leaderboards are explicitly excluded from the MVP. Stars, achievements, levels and coins are built since 2026-12-26; leaderboards are retained for future phase planning.

1. User completes an eligible activity or reaches a milestone.
2. System evaluates the relevant progression and achievement rules.
3. System records the eligible result.
4. System awards the applicable stars and/or achievement.
5. If the lesson, achievement or weekly challenge brings coins, system credits them to the separate balance.
6. User can review their achievements, stars and level in their profile, and see what brings the next achievement.

Stars must not be treated as spendable currency. Duplicate awards, reversals, and reward idempotency rules are specified in `BUSINESS_RULES.md`.

## 12. Flow: Cosmetic Shop

**Decision confirmed 2026-11-22:** The cosmetic shop is explicitly excluded from the MVP. It is built since 2026-12-26.

1. User opens the shop.
2. System displays available cosmetic items and their prices.
3. User selects an item. The page shows it on their own timer and cube, and they can try it on the timer.
4. System checks item availability and the user's currency balance.
5. If sufficient, system confirms the purchase according to the approved confirmation policy.
6. System deducts currency and grants the cosmetic item as one consistent transaction.
7. User equips or applies the item where applicable.

**Alternative paths**
- Insufficient balance: show the required and available amounts.
- Item unavailable or already owned: prevent duplicate purchase and explain the state.
- Purchase processing fails: do not deduct currency without granting the item.
- Concurrent purchase attempts: prevent double spending.

Only cosmetic items are intended for the shop. The items, their prices and the ownership rules are specified in `BUSINESS_RULES.md`, section 10.

## 13. Flow: Free and Premium Access

Premium is not part of the MVP. It is ready since 2026-12-26 and switched off. As long as it is off, everything is free. Its pages do not exist then.

1. User opens Premium from the account menu, the account page, or a place that says that something is part of Premium.
2. The page compares the two plans. Visitors can read it as well.
3. User chooses to get Premium. Visitors sign in first and come back to the same page.
4. User chooses to pay every month or every year, and sees what is paid today.
5. System leads to the payment page of Stripe, where the user enters the email address for the receipts and how to pay.
6. After the payment, Stripe leads back and tells the server about it. The page waits for that, and then says that Premium has begun.
7. The account page shows the plan, when it is paid again, and a way to the page of Stripe where the user can cancel, change how to pay, and see the receipts.

**Alternative paths**
- User leaves the payment page: nothing is charged, and the choice of the plan is shown again.
- The payment takes longer to arrive: the page says so, and that nobody has to pay again.
- User already has Premium: the page offers the account page in place of a second subscription.
- User cancels: Premium stays until the end of the time that is paid for, and the account page says until when.
- A later payment fails: the account page says so. Premium stays while Stripe tries it again.
- User deletes the account: the question says that Premium ends at once.

The server checks each time whether a user has Premium. What the page shows is never enough.

## 14. Flow: Challenges and Competitions

1. User opens the challenges or competitions area.
2. System displays currently available activities and eligibility information.
3. User selects an activity.
4. System presents rules, time window, and participation requirements.
5. User joins or starts the activity.
6. System records eligible participation and results.
7. System displays the outcome and any applicable recognition.

The leaderboards are open to everyone at `/community`: the user chooses what is ranked, reads their own place, and opens the profile of anyone on the list. Users whose profile is private read why they have no place and where they can change that.

The challenges of the week are at `/community/challenges`. Nobody has to join: the page counts what the user has saved since Monday, and leads to where each challenge is done. The coins of a completed one are credited when the user next opens the page or the shop.

The competition of the week is at `/community/competition`:

1. System shows the results so far, the rules and the end of the competition. Everyone can read them.
2. User starts, and the timer shows the first of the five scrambles.
3. User solves the cube, chooses a penalty where there is one, and saves the solve. It stays as it is.
4. System shows the next scramble. The user can leave after any saved solve and go on later in the week.
5. After the fifth solve the system leads back to the results and shows the average and the place.

Users with a private profile can take part and read why they have no place. The results of earlier weeks can be opened from the same page.

## 15. Flow: Community Features

1. User opens the community area.
2. System displays available community spaces or conversations.
3. User views or participates according to permissions and community rules.
4. System applies moderation and reporting mechanisms.
5. User can report content or another user where that capability is provided.

This covers public profiles and the messages of the chat: a signed-in user reports one of them, and an administrator reads the report on the page "Reports" of the admin panel, then deletes the message, hides the profile or dismisses the report.

Blocking other users and notifications are TBD.

## 16. Flow: Settings and Profile

1. User opens profile or settings.
2. System displays editable account and preference information.
3. User changes an allowed setting.
4. System validates and saves the change.
5. System confirms the update or explains the validation error.

For a picture, the user chooses a file, moves and enlarges it until the square shows what others are to see, and saves it. Without a picture, the profile shows the cube face that is made from the name.

To be seen by others, the user turns on "Public profile" on the account page. From there they open the page that others see, which they can also do before, and copy its link. The page shows what is defined in [BUSINESS_RULES.md](BUSINESS_RULES.md), BR-ACC-003. Whoever opens the link of a private profile learns only that there is no such profile.

Once there are several languages, the user chooses one on the settings page, and the page is loaded again in it. A visitor chooses it at the foot of the start page. Lessons, algorithms and news stay in English.

Notification settings are TBD.

## 17. Flow: Administrator Content Management

**Decision confirmed 2026-12-22:** The admin panel is explicitly excluded from the MVP. It was added after it.

1. Administrator authenticates.
2. System verifies administrative permission.
3. Administrator opens the admin panel from the account menu.
4. Administrator creates, edits, previews, publishes, unpublishes, or archives content according to permissions.
5. System validates the content and records the change.
6. System makes published content available according to its visibility and entitlement rules.

The panel has the pages of the Sitemap. An approval workflow and a finer permission matrix are TBD.

## 18. Cross-Flow Requirements

- A user's progress and solve records must be associated with the correct account.
- Access to protected resources must be checked consistently.
- Failed writes must not silently create partial reward or purchase transactions.
- User-facing flows must communicate success, validation errors, and recoverable failures.
- Important actions must be safe against accidental duplicate submissions.
- Exact accessibility, localisation, privacy, and security requirements are defined in the corresponding requirements documents.

## 19. Open Decisions

The following journey-related policies are tracked as TBD.

| # | Flow Area | Decision | Status |
|---|---|---|---|
| 1 | Authentication | Registration fields and verification policy | **Decided** — see `../04-architecture/AUTHENTICATION_AND_SECURITY.md` |
| 2 | Onboarding | Onboarding questions and learning-path selection logic | **Decided 2026-12-26** — one question, how fast the user solves a cube, asked once and stored with the settings (`../04-architecture/API_DESIGN.md`, section 5.2). The answer only picks what is shown first; everything stays open |
| 3 | Learning | Lesson completion and course progression rules | **Decided** — see BR-LRN-004 in `BUSINESS_RULES.md` |
| 4 | Practice | Algorithm practice modes and mastery criteria | Open |
| 5 | Timer | Lessons and statistics without a connection (the timer without one decided in section 9, controls decided in section 9, inspection and timer settings in `../04-architecture/API_DESIGN.md`, section 5.2, penalties decided in `../04-architecture/DOMAIN_AND_DATABASE.md`, scramble source in `../04-architecture/SYSTEM_ARCHITECTURE.md`) | Open |
| 6 | History | Statistical recalculation after a change (editing and deleting solves decided in section 10) | **Decided** — statistics are calculated from the stored solves on every request |
| 7 | Progression | Stars, levels, achievement, and currency calculation | **Decided 2026-12-26** — see `BUSINESS_RULES.md`, sections 7 to 9 |
| 8 | Shop | Shop catalogue, purchase confirmation, and refund policy | **Decided 2026-12-26** — see `BUSINESS_RULES.md`, section 10. A purchase is confirmed in a dialog, and there are no refunds |
| 9 | Monetisation | Free/Premium entitlement matrix and subscription lifecycle | **Decided 2026-12-26** | See `BUSINESS_RULES.md`, section 11. Ready but switched off. |
| 10 | Social | Challenge, competition, and community scope | Open |
| 11 | Settings | Privacy (account deletion decided in `BUSINESS_RULES.md`, BR-ACC-005; timer settings decided in `../04-architecture/API_DESIGN.md`, section 5.2) | Open |
| 12 | Administration | Administrator permissions and content workflows | **Decided 2026-12-22** | Excluded from MVP; retained for future phase. |

**Document status:** Initial Draft.
