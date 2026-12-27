# Cubiland — User Flows

**Version:** 2.0  
**Status:** Implemented for the pages that exist; see the [Sitemap](Sitemap.md), section 4  
**Last Updated:** 2026-12-24

## 1. Overview

This document describes the main user journeys and interaction sequences within Cubiland, as shown in the design of December 2026.

The numbers in brackets are the numbers of the screens in Figma and in `frontend/design/screens/03-ui-design/`. The [Sitemap](Sitemap.md) lists all pages and says which of them are planned after the first release.

## 2. User Flow Index

| ID | User Flow | Description |
|---|---|---|
| UF-01 | Registration & Login | Account creation and authentication |
| UF-02 | Onboarding | Initial user setup |
| UF-03 | Course Learning | Accessing and completing lessons |
| UF-04 | Practice | Practicing algorithms and cubing techniques |
| UF-05 | Timer & Solve Recording | Timing and recording solves |
| UF-06 | Solve History | Reviewing previous solves |
| UF-07 | Statistics & Progress | Tracking performance and improvement |
| UF-08 | Gamification | Stars, achievements, levels, and rewards |
| UF-09 | Shop | Spending coins on looks for the timer and the cube |
| UF-10 | Premium | Comparing the plans and subscribing |

## 3. Detailed User Flows

### UF-01 — Registration & Login

**Goal:** Allow users to create an account or access an existing account.

**Create an account**
1. The visitor opens the start page (00-01) and chooses "Create account".
2. They enter a username, an email address and a password (01-02).
3. Cubiland sends a link and asks them to check their email (01-04). They can send it again after a short wait or use another address.
4. The link opens the confirmation (01-05), and they sign in (01-01).

**Continue with Google** (only once it is switched on)
1. The button stands below the form of both pages (01-01, 01-02) and leads to Google.
2. A new user chooses a username. If the address belongs to an account, its password is entered once. An account whose address was never confirmed opens without it.
3. The account page shows the connected Google account, and connects or disconnects it.

**Set a new password**
1. "Forgot your password?" asks for the email address (01-03). The answer does not reveal whether the address belongs to an account.
2. The link in the email opens the page for the new password (01-03).
3. After saving it, the user is signed out everywhere and signs in again.

**Errors**
- Wrong details when signing in (01-01) and fields that need a correction (01-02) are explained on the same page.
- A link that was already used or is too old leads to a page that sends a new one (01-06).
- When a session ends, a dialog asks the user to sign in again and brings them back to the same page (13-01).

### UF-02 — Onboarding

**Goal:** Introduce new users to Cubiland and prepare their initial experience.

1. After the first sign-in, Cubiland asks how fast the user solves a cube (02-02). There are five answers, and the step can be skipped.
2. The next page suggests a first step (02-03) beside the timer and the way to the overview:

   | Answer | First step |
   |---|---|
   | I can't solve it yet | Lesson 1 |
   | In about a minute | The PLL cases, beginning with the four that only move edges |
   | In 30 seconds | Name the case with all 21 PLL cases |
   | In 20 seconds | The OLL cases |
   | In 12 seconds or less | The timer, without a page in between |

3. The overview of the first day shows lesson 1, or the first step of the answer until a lesson is started, and explains what appears after the first solves (03-01).

Only an account without a solve and without a started lesson is asked. The answer is saved with the settings.

### UF-03 — Course Learning

**Goal:** Allow users to study structured speedcubing lessons.

1. The user opens Learn (04-01) and chooses the course, or continues the next lesson from the overview (03-01).
2. The course page (04-02) shows each lesson as done, next or locked. One sticker is one lesson.
3. In the lesson (04-03) they read the steps, play the moves on the cube and practice.
4. "Complete lesson" leads to the finished lesson (04-04), which opens the next one.

**Rules and alternative paths**
- Lessons open one after another. Finished lessons stay open.
- A locked lesson says which lesson opens it (13-01).
- Visitors see the course and its lessons (04-02), but need a free account to open one.

### UF-04 — Practice

**Goal:** Allow users to practice algorithms and improve execution.

**Drill**
1. The user opens Practice (06-01), chooses a drill and the cases they want.
2. Each question shows a case (06-02), and the answer explains how to recognize it.
3. The result (06-02) shows the time for each case and the cases to look at again.

**Algorithms**
1. The user finds a case by its picture, its name or its moves (05-01).
2. The page of the case (05-02) shows the moves, how to spot it, how to set it up and the last attempts.
3. "Practise" starts a drill with this case.

The overview (03-01) also suggests practice from the finished lessons.

### UF-05 — Timer & Solve Recording

**Goal:** Allow users to time solves and record their performance.

1. The timer (06-03) shows a scramble and the cube as it should look after it.
2. If inspection is on, the user starts it and plans the solve while the seconds count.
3. They hold the spacebar, or the screen on a phone. The clock turns red.
4. After the hold time the whole screen turns green. Letting go starts the clock.
5. While the clock runs, nothing else is visible. Any key stops it, or only the spacebar, depending on the settings. If the user times each step, the steps stand below the time, each press ends one, and the last one stops the clock (no frame).
6. The result (06-04) shows the time and what is new, such as a personal best or a goal that is reached. The user can add +2 or DNF, delete the solve or start the next one.

**Alternative paths**
- **Sessions:** the user switches, creates, renames and deletes sessions (06-03). Deleting a session also deletes its solves, after a confirmation (13-01).
- **Other cubes:** below the name of a new session the user chooses between 2×2×2, 3×3×3 and 4×4×4 (no frame). Sessions for the 2×2×2 and the 4×4×4 have the name of their cube beside their own. The scramble and the net follow the cube of the session in use.
- **Folders:** "Move" at a session puts it into a folder. Folders stand below the other sessions, here and in the menus, and open and close. The one with the session in use is open. They have no frame.
- **Typing times:** a field takes the place of the clock, for users with a timer on the table. It has no frame; it uses the figures and the place of the clock.
- **Timers and cubes with Bluetooth:** "Connect" beside the scramble opens a dialog with both, in browsers that can do it (no frame). With a cube, the moves that are done step back and the next one is underlined; a line below the scramble says how to go on, or how to turn back.
- **Today's scramble:** the start page (00-01), the sign-in page (01-01) and the overview show the scramble of a famous solve, another one each day. After a solve with it, the result also says how long its solver needed.
- **Without a connection:** the page that says that Cubiland cannot be reached offers the timer to users who were signed in (no frame). Beside the clock stand the solves that wait, and "Connect". A message offers to save them once the connection is back.
- **Without an account:** the timer works, but the times are gone when the page is reloaded or closed (06-03).
- **Solve not saved:** the time stays on the page, and the user can save it again or throw it away (06-04). Leaving the page asks first (13-01).
- **Settings:** inspection, alerts, hold time, what stops the clock, whether each step is timed, the smallest unit and saving every solve are set on the settings page (08-07). The theme of the whole app stands below them (no frame); the page shows it as soon as it is chosen. Once there are several languages, the language stands there too.
- **Languages:** the globe at the foot of the start page (00-01) shows the language, and the others once there are some. Choosing one loads the page again.

### UF-06 — Solve History

**Goal:** Allow users to review and manage their solve records.

1. The user opens Statistics and chooses History (07-01), or follows "All solves" from the timer.
2. Solves are grouped by day and can be filtered by session. With sessions for several cubes there is one "All" for each cube.
3. A solve opens in the list on a desktop (07-01) and on its own page on a phone (07-02).
4. Below the penalty the user can write a note and the solution (no frame). The solution is shown step by step, with the cube after the chosen one.
5. Deleting a solve asks first (13-01) and works out the averages again.
6. "Export" beside the title saves the solves of the chosen sessions as a file, and "Import" adds those of a file from csTimer. Before the first solve the empty page leads to the import as well. Both have no frame; the dialogs look like those of 13-01.
7. "Share" makes a square picture of the solve in the look of the user. A dialog shows it, and the user can hand it to another app, save it or copy it (no frame). A best average, a new personal best in the timer and a result of the weekly competition have the same button.

### UF-07 — Statistics & Progress

**Goal:** Help users understand their performance and improvement over time.

1. The user opens Statistics (07-03) and chooses one session, or all sessions with the same cube.
2. The page shows the change over time, the personal best, the mean, the best of every average and where the times land.
3. "See solves" opens the solves of a best average (07-03) and shows which ones count.
4. From the second month on, a table compares the mean, the best time and the number of solves of every month (no frame).
5. For users who time each step, the page ends with the mean and the best time of every step (no frame).
6. The overview shows how far each goal of the user is. A dialog sets, changes and removes them (no frame).

**Few solves:** each average says how many solves are still missing (07-03).

Comparing the months belongs to Premium, once Premium is switched on. In its place stands a sentence that says so.

### UF-08 — Gamification

**Goal:** Encourage consistent learning and practice through gamification.

1. Finishing lessons, solves and other goals earns achievements. Each one teaches the user's cube a pattern (08-01).
2. Stars show what the user has done and cannot be spent. Six levels are the six faces of a cube (08-03).
3. Coins are earned and spent in the shop. The list shows every change and the balance (08-02).

**Samples in the design:** the achievements, the stars, the stars for each level and the coin amounts.

### UF-09 — Shop

**Goal:** Let users spend coins on looks for their timer and cube.

1. The user opens the shop and chooses timer digits, a mat or a sticker set (10-01). The page shows it on their own timer and cube before they pay.
2. "Try it on the timer" opens the timer with the item.
3. Buying asks first and shows how many coins are left (10-02).
4. "Yours" lists what the user owns and what is in use (10-03).

**Alternative paths:** too few coins, an item the user already owns, and an item that is not on sale each have a dialog (13-01).

Items never make a solve faster. All items and prices in the design are samples.

### UF-10 — Premium

**Goal:** Let users compare the plans and subscribe.

1. The user opens Premium from the account menu, the account page or a lesson that belongs to Premium (13-01).
2. The page (11-02) compares Free and Premium, and names the courses of each. The beginner course stays free.
3. The checkout (11-03) offers a monthly or yearly payment and then leads to the page of the payment service.
4. Stripe leads back to the checkout, which waits until the payment has arrived.

Premium is switched off until the prices are decided. What belongs to each plan is defined in [BUSINESS_RULES.md](../02-requirements/BUSINESS_RULES.md), section 11.

## 4. Flow Diagrams

The Figma page "01 - Architecture" contains the flow diagrams of 2026-11. They were not redrawn for the new design. Where they differ, this document and the UI Design page apply.

New or updated diagrams should include:
- Starting point
- User actions
- System responses
- Decision points
- Alternative paths
- Completion state
- Error states where applicable

## 5. Design References

**Figma UI Design:** [Cubiland — UI Design](https://www.figma.com/design/koIB4YZF2P1bfkXj0xOpLa/Cubiland-%E2%80%94-UX-UI-Design?node-id=1-845)

**Figma User Flows:** [Cubiland — Figma User Flows](https://www.figma.com/design/koIB4YZF2P1bfkXj0xOpLa/Cubiland-%E2%80%94-UX-UI-Design?node-id=6-3&t=kjRGJoPFvCzcoXBv-4)
