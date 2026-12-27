# Business Rules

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

This document defines product-level rules that govern access, learning progress, solve records, progression, rewards, the shop, subscriptions, and competitive features.

A rule marked **TBD** is intentionally unresolved. It must not be implemented based on an assumption.

## 3. General Rules

| ID | Rule |
|---|---|
| BR-GEN-001 | A user's private data and progress belong to that user's account. |
| BR-GEN-002 | Product rules must be applied consistently across the user interface and server-side operations. |
| BR-GEN-003 | A user must not receive a benefit or entitlement solely because a client-side interface claims that an action succeeded. |
| BR-GEN-004 | Duplicate processing of the same eligible event must not grant duplicate one-time rewards. |
| BR-GEN-005 | Unpublished or unavailable content must not be accessible through ordinary user-facing flows. |

## 4. Account and Profile Rules

| ID | Rule |
|---|---|
| BR-ACC-001 | Account identity and uniqueness are determined by the approved registration policy. **TBD** |
| BR-ACC-002 | A user may access private account data only after successful authentication and authorisation. |
| BR-ACC-003 | **Decided 2026-12-26:** A profile is private until its owner makes it public. Until then, only friends see it (BR-COM-004). Then everyone, also without an account, sees the picture, the names, the bio, the day of the registration, the number of solves, the best times, the stars, the level and the earned achievements. The email address, the sessions, the lessons and the single solves are never shown, except for the solves of a competition. Search engines are asked not to list profiles. |
| BR-ACC-004 | Account suspension policies must be defined before public launch. **TBD** |
| BR-ACC-005 | **Decided 2026-12-26:** Users can delete their account themselves, with their password or, without one, with their Google account. It takes effect at once and cannot be undone. Everything that belongs to the account is deleted with it, and the username and the email address are free again. |
| BR-ACC-006 | **Decided 2026-12-26:** Users can download everything that is kept about them as one JSON file. |
| BR-ACC-007 | **Decided 2026-12-26:** A profile shows a cube face that is made from the name, or a picture that the user has uploaded. Uploaded pictures are drawn anew, so that they contain nothing but the picture. A picture that was replaced or removed, or whose account was deleted, is deleted within about a day. |
| BR-ACC-008 | **Decided 2026-12-27:** Users can sign in with a Google account, once it is switched on. Google tells Cubiland their email address and a number that stands for the Google account, and nothing else about them. A new user chooses a username and has no password. |
| BR-ACC-009 | **Decided 2026-12-27:** A Google account opens an account of Cubiland only after both were connected. If the address belongs to an account already, its password is asked for once. An account whose address was never confirmed goes to the owner of the Google account, and its password is deleted. An account has one Google account at most, and the other way round. |
| BR-ACC-010 | **Decided 2026-12-27:** Google can be disconnected only from an account that has a password. A user without one can choose it with a link that is sent by email. |

## 5. Learning and Course Rules

| ID | Rule |
|---|---|
| BR-LRN-001 | The initial learning focus is the 3×3×3 cube. |
| BR-LRN-002 | The beginner course is part of the confirmed MVP scope. |
| BR-LRN-003 | A user sees a course only if it is published, and opens a lesson only if it is published too. In a course that needs Premium this also takes Premium (BR-PRE-011). |
| BR-LRN-004 | **Decision confirmed 2026-12-23:** Users complete the lessons of a course one by one, in the order of the course. A lesson stays locked until every lesson before it is completed. A lesson is completed with an explicit action, can then be opened again and stays completed. |
| BR-LRN-005 | **Decision confirmed 2026-11-22:** CFOP and Full CFOP are explicitly excluded from the MVP. They will be considered for future phases. |
| BR-LRN-006 | Additional puzzle types and methods may be added in later product stages; exact scope is **TBD**. The timer already knows other cubes (BR-SLV-016), but there are no lessons, algorithms or drills for them. |
| BR-LRN-007 | A learning streak is the number of days in a row on which a user started or completed a lesson. It ends when a whole day passes without either. Opening a lesson again does not count, because it is not recorded. Days begin at midnight in the user's current time zone. |
| BR-LRN-008 | The CFOP course is for users who can already solve the cube. It teaches the cross at the bottom, the first two layers in pairs, and the last layer in two looks for OLL and two for PLL, with 16 sequences. Full CFOP follows it and teaches all 57 cases of OLL and all 21 of PLL in groups that look alike, with the moves of the list of algorithms. |
| BR-LRN-009 | Two short courses add to CFOP: Advanced F2L, about fewer moves and stops in the first two layers, and Finger tricks, about how to turn. Nobody has to take the courses in order. |
| BR-LRN-010 | **Decided 2026-12-26:** Every lesson with moves can also be watched. The video is made from the lesson: the cube does its moves, and its text runs along as captions, without sound. So it always says the same as the text, also after a change in the admin panel. Watching a video does not complete the lesson. |

## 6. Solve and Statistics Rules

| ID | Rule |
|---|---|
| BR-SLV-001 | A saved solve record must belong to exactly one user account. |
| BR-SLV-002 | A solve record must contain a duration and the timestamp required for history and analysis. |
| BR-SLV-003 | Penalty (`NONE`, `PLUS_TWO`, `DNF`), optional scramble, and solve session are decided. Every solve belongs to a session, and deleting a session deletes its solves (see `../04-architecture/DOMAIN_AND_DATABASE.md`). The solving method and device metadata are not part of the MVP. |
| BR-SLV-004 | Penalised and DNF attempts keep their raw duration and carry a penalty value; a DNF is never stored as a fabricated duration. Handling of cancelled or invalid attempts is **TBD**. |
| BR-SLV-005 | Statistics must be calculated using explicitly defined inclusion and exclusion rules. |
| BR-SLV-006 | When an eligible solve is edited or deleted, dependent statistics must reflect the updated dataset. |
| BR-SLV-007 | **Decision confirmed 2026-12-23:** Statistics are calculated as described in section 6.1, for all of a user's solves with one cube or for one session. |
| BR-SLV-008 | A visitor's solves are never saved: they stay in the open page until it is reloaded (DEC-021). |
| BR-SLV-009 | The solves of today are all solves from midnight to the next midnight in the user's current time zone, including DNFs. |
| BR-SLV-010 | A typed time is a solve like any other: it gets the scramble that was shown, counts in every statistic and can get a penalty. It is saved at once, also when the user saves only chosen solves. Without a point, the last two of three or more digits are the hundredths, so `10245` is `1:02.45`. |
| BR-SLV-011 | An export holds the solves that the history shows: those of one session or of all. A penalty stands beside the measured time and is never added to it without saying so. The file for csTimer has the form of csTimer's own export, which replaces the solves and settings there; the user is told so before the download. |
| BR-SLV-012 | An import adds the chosen sessions of a csTimer file. The solves of each go into the user's session with the same name, or into a new one. A session without a name in csTimer becomes "csTimer 1" and so on, so that it is not mixed with "Session 1". No solve is added twice. A session for the 2×2×2 or the 4×4×4 goes into one for the same cube. Sessions for other puzzles, and for only a part of a solve, are left out. Solves without a date, which old versions of csTimer did not keep, get one of 2016 or earlier that keeps their order. |
| BR-SLV-013 | A session is in one folder or in none, and folders are not nested. A folder begins with its first session and is gone with its last one. Removing a folder keeps its sessions. Folders only tidy up: statistics are for one session or for all with the same cube. |
| BR-SLV-014 | A saved solve can have a note and a reconstruction, which is the solution as the user writes it down: one step in each line, with its name behind two slashes. Only known moves are accepted. A solution that does not solve the scramble can still be saved, and the user is told so. Turning the whole cube does not count as a turn. An export has both texts; csTimer has only one for each solve, so they are joined there, and an import makes it the note. |
| BR-SLV-015 | A user can have the timer measure 3 or 4 steps of a solve. Each press ends a step, and the last one the solve. Presses less than 0.1 seconds after the last one do not count, because hands often hit several keys. The steps of a saved solve cannot be changed. Solves of csTimer keep their steps in an import and in an export; other numbers of steps than 3 and 4 are shown without names. Practice drills are not divided into steps. |
| BR-SLV-016 | **Decided 2026-12-27:** A session is for one cube: the 2×2×2, the 3×3×3 or the 4×4×4. The user chooses it when creating the session and cannot change it later, because its solves were made with that cube. Without a choice it is the 3×3×3, as for the first session and for visitors. |
| BR-SLV-017 | **Decided 2026-12-27:** Times of different cubes are never compared. Personal bests, averages, charts, months and steps are for one session, or for all sessions with one cube. Goals for times, achievements for times, leaderboards, profiles, the comparison with friends and the weekly competition are about the 3×3×3. What counts solves and not times, such as the daily goal, the challenges and the achievements for many solves, counts those with every cube. |
| BR-SLV-018 | **Decided 2026-12-27:** Without a connection, whoever was signed in last in a browser can go on with the timer there. The solves go into the session that they used last there, or into their newest one. They wait in the browser until their user is connected and signed in, and are never added to another account. After signing out, the browser no longer offers this. |
| BR-SLV-019 | **Decided 2026-12-27:** Users and visitors can connect a timer or a smart cube with Bluetooth, once it is switched on. A connected timer starts and stops the clock, and the time that it shows is saved. The spacebar and the screen then only begin the inspection, and can stop a solve. |
| BR-SLV-020 | **Decided 2026-12-27:** A connected cube is followed through the scramble, and the way back is shown after a wrong turn. Once it is scrambled, the first turn starts the clock, and the solved cube stops it. The turns are saved as the solution of the solve, with its steps if the user times them. The first two layers that are finished first decide which cross counts. Cubes work only in sessions for the 3×3×3. |

### 6.1 Statistics Formulas

The formulas follow the [WCA Regulations](https://www.worldcubeassociation.org/regulations/) of April 1, 2026 (9f8 to 9f11) where these define them. For the longer averages, which the WCA does not have, they follow [csTimer](https://github.com/cs0x7f/cstimer/blob/master/src/js/stats/timestat.js) and [Twisty Timer](https://github.com/aricneto/TwistyTimer).

**Time of a solve.** `PLUS_TWO` adds 2 seconds to the measured time. A `DNF` has no time and counts as the worst result.

| Statistic | Solves | Left out at each end | DNFs allowed | Calculation |
|---|---|---|---|---|
| Single | 1 | 0 | 0 | The time of the solve |
| Mo3 | 3 | 0 | 0 | Mean of all 3 |
| Ao5 | 5 | 1 | 1 | Mean of the middle 3 |
| Ao12 | 12 | 1 | 1 | Mean of the middle 10 |
| Ao25 | 25 | 2 | 2 | Mean of the middle 21 |
| Ao50 | 50 | 3 | 3 | Mean of the middle 44 |
| Ao100 | 100 | 5 | 5 | Mean of the middle 90 |
| Mean | All | DNFs only | Any number | Mean of every solve that is not a DNF |

- The averages of 5 to 100 leave out the best and the worst 5 % of their solves, rounded up to whole solves.
- With more DNFs than allowed, the average is a DNF.
- With too few solves, an average has no value. That is not a DNF, and is shown differently.
- **Personal best** is the fastest solve that is not a DNF. Of equally fast solves it is the earliest.
- **Current** is the result of the newest solves. **Best** is the best result of any consecutive solves, and a DNF only if every result is one.
- **Cubes:** every statistic is about one cube. "All solves" are those of all sessions with this cube.
- **Sessions:** Mo3 and the averages never mix the solves of two sessions. For all of a user's solves, the best is the best of any session, and the current result belongs to the session with the newest solve. An average therefore needs enough solves in one session.
- **Order:** by the time a solve was completed (`solved_at`), and by `id` where that is equal, as in the solve history.
- **Limit:** the current and best Single and averages, and the mean shown with them, cover at most the newest 50,000 solves. The personal best, the mean and the number of solves in the overview, and the solve times over time, always cover all of them. In a longer history, the personal best can therefore be faster than the best Single.
- **Rounding:** everything is calculated from whole milliseconds. Means and averages are rounded to whole milliseconds, half a millisecond up. The best average is chosen before rounding. The WCA instead cuts every time to hundredths and rounds the average to hundredths, so an average can differ from the official one by a hundredth.

### 6.2 Practice Rules

| ID | Rule |
|---|---|
| BR-PRC-001 | A drill has a result only when it was finished. A drill that was stopped early leaves nothing behind. |
| BR-PRC-002 | "Name the case" and "One algorithm, ten times" have ten questions or repetitions. "White cross" has three scrambles, as in its lesson, and "Slow solve" has one solve. "Your slowest cases" has ten repetitions of up to five cases, which take turns, and needs at least three cases with a time. |
| BR-PRC-003 | The time of a drill is the mean time of its attempts, rounded to whole milliseconds. "White cross" has no time, because planning is not a race. |
| BR-PRC-004 | A slow solve is not a solve of the timer: it does not appear in the solve history or the statistics. |
| BR-PRC-005 | A drill result must belong to exactly one user account. The list of drills shows the newest result of each drill. |

### 6.3 Algorithm Rules

| ID | Rule |
|---|---|
| BR-ALG-001 | An attempt is the time a signed-in user took to do the moves of one case of F2L, OLL or PLL. It must belong to exactly one user account. |
| BR-ALG-002 | The best time of a case is the shortest of all attempts at it. |
| BR-ALG-003 | An attempt is not a solve: it does not appear in the solve history or the statistics. |
| BR-ALG-004 | Attempts are kept until the account is deleted. They cannot be changed or deleted one by one. |
| BR-ALG-005 | A signed-in user can mark a case as "Learning" or "Learned", and take the mark away again. Only the user changes a mark; attempts and drills do not. |
| BR-ALG-006 | The slowest cases of a user are those with the longest mean time of their newest five attempts. Older attempts do not count, so a case that has become fast leaves the list. |

## 7. Stars

| ID | Rule |
|---|---|
| BR-STR-001 | Stars are an achievement or score metric. |
| BR-STR-002 | Stars are not spendable currency. |
| BR-STR-003 | Stars have a leaderboard of their own. They do not change the place on another one. |
| BR-STR-004 | **Decided 2026-12-26:** Stars come only from achievements. Each achievement is worth a fixed number of them, listed in section 9. |
| BR-STR-005 | **Decided 2026-12-26:** Stars are never lost. An achievement stays when the solve that brought it is deleted or gets a penalty. |
| BR-STR-006 | The rules of the leaderboards are in section 12. |

## 8. In-Game Currency

**Decision confirmed 2026-11-22:** In-game currency is explicitly excluded from the MVP. It is built since 2026-12-26 and is called coins.

| ID | Rule |
|---|---|
| BR-CUR-001 | In-game currency is a separate system from stars. |
| BR-CUR-002 | Currency may be awarded for selected achievements or milestones. |
| BR-CUR-003 | Currency is spent in the shop. |
| BR-CUR-004 | **Decided 2026-12-26:** A completed lesson and a completed weekly challenge bring 20 coins each, and an achievement those of the table below. What a user did before the shop existed counts as well. Coins cannot be bought. |
| BR-CUR-005 | **Decided 2026-12-26:** Prices and what is on sale are listed in section 10. |
| BR-CUR-006 | Currency transactions must be recorded so that grants and deductions can be audited. |
| BR-CUR-007 | A failed purchase must not deduct currency without granting the purchased item. |
| BR-CUR-008 | Duplicate processing of a reward event must not credit currency more than once. |
| BR-CUR-009 | **Decided 2026-12-26:** Coins do not expire, and cannot be transferred or refunded. Like stars, they stay when a solve is deleted. Whether they can be adjusted administratively is **TBD**. |

| Achievement | Coins |
|---|---|
| First solve | 20 |
| Sharp eye | 30 |
| Century | 50 |
| Sub 60, Sub 30, Sub 20, Full PLL, Half a thousand | 100 each |
| Sub 15, Full OLL, Thousand | 150 each |
| Sub 10 | 200 |

"Off the ground" and "Beginner graduate" bring stars but no coins, because each of their lessons already does.

## 9. Achievements and Levels

**Decision confirmed 2026-11-22:** Stars, achievements, and progression levels are explicitly excluded from the MVP. They are built since 2026-12-26.

| ID | Rule |
|---|---|
| BR-ACH-001 | Achievements recognise defined user milestones or accomplishments. |
| BR-ACH-002 | Most achievements also bring coins; the amounts are listed in section 8. |
| BR-ACH-003 | **Decided 2026-12-26:** The achievements are those of the table below. Each can be earned once, and is dated with the moment its condition was met. |
| BR-ACH-004 | A one-time achievement reward may be granted only once per eligible user and achievement. |
| BR-ACH-005 | An achievement is awarded when the user next opens the account menu or the profile. What they did before counts as well, but a solve that is deleted by then brings nothing, such as that of a timer stopped by mistake. |
| BR-ACH-006 | Only saved solves count. A solve with a time limit needs a time, so a DNF does not meet it, and a +2 counts with its two seconds. |
| BR-LVL-001 | Levels are part of the user progression experience. |
| BR-LVL-002 | **Decided 2026-12-26:** The level follows from the stars alone. There is no XP, and a level opens or closes nothing: courses, drills and the timer are the same on every level. |
| BR-LVL-003 | **Decided 2026-12-26:** There are six levels, one for each face of the cube, and each has nine stickers. A sticker costs five stars on level 1 and five more on each further level. The levels start at 0, 45, 135, 270, 450 and 675 stars; with 945 stars the cube is complete. Levels are never reset. |

| Achievement | Condition | Stars |
|---|---|---|
| First solve | One saved solve | 10 |
| Off the ground | The first lesson of the beginner course is completed | 10 |
| Sub 60 | A solve under 60 seconds | 20 |
| Century | 100 saved solves | 30 |
| Sharp eye | All ten answers right in one drill of "Name the case" | 30 |
| Sub 30 | A solve under 30 seconds | 50 |
| Full PLL | A time for each of the 21 PLL cases | 50 |
| Half a thousand | 500 saved solves | 60 |
| Beginner graduate | All lessons of the beginner course are completed | 100 |
| Sub 20 | A solve under 20 seconds | 100 |
| Full OLL | A time for each of the 57 OLL cases | 100 |
| Thousand | 1,000 saved solves | 100 |
| Sub 15 | A solve under 15 seconds | 150 |
| Sub 10 | A solve under 10 seconds | 200 |

### 9.1 Goals

| ID | Rule |
|---|---|
| BR-GOL-001 | **Decided 2026-12-26:** A user can set a time to beat for the single and the averages of 5, 12 and 100, and a number of solves for each day. There is at most one goal of each kind. |
| BR-GOL-002 | A goal with a time is reached when the best result of any session is faster. The same time does not reach it. Only a time that the user has not beaten yet can be set. |
| BR-GOL-003 | The daily goal counts the saved solves of all sessions since midnight, in the time zone of the browser, and begins anew each day. |
| BR-GOL-004 | A goal brings no stars and no coins, because the user chooses it. |
| BR-GOL-005 | A goal stays until the user changes or removes it, also after it is reached. |

## 10. Cosmetic Shop

**Decision confirmed 2026-11-22:** The cosmetic shop is explicitly excluded from the MVP. It is built since 2026-12-26.

| ID | Rule |
|---|---|
| BR-SHP-001 | The shop is intended for cosmetic items only. |
| BR-SHP-002 | Cosmetic items may include themes, profile decorations, and timer appearance customisations. |
| BR-SHP-003 | Cosmetic purchases must not provide gameplay advantages. |
| BR-SHP-004 | A purchase requires sufficient currency and an available item. |
| BR-SHP-005 | Currency deduction and item granting must be treated as one consistent purchase operation. |
| BR-SHP-006 | **Decided 2026-12-26:** The items are those of the table below. Each can be bought once and stays with the user. There are no refunds and no gifts. |
| BR-SHP-007 | **Decided 2026-12-26:** One item of each kind is in use. Everyone has the free one from the beginning, and can go back to it at any time. |
| BR-SHP-008 | **Decided 2026-12-26:** An item can be tried on the timer before it is bought. |
| BR-SHP-009 | **Decided 2026-12-26:** An item that is not on sale stays in the shop and cannot be bought. Those who have it keep it. |

| Kind | Items and their prices in coins |
|---|---|
| Timer digits | Round 0, Stickers 60, Segments 80, Heavy 40 |
| Mats | Slate 0, Moss 40, Night 40, Brick 40, Plum 40 (not on sale) |
| Sticker sets | Classic 0, Pastel 100, Earth 100, Bright 150 |

The digits change every large time, the mat the dark ground of every page, and the sticker set every cube. A picture made from a name keeps its colours, so that it looks the same to everyone.

## 11. Free and Premium Rules

Premium is not part of the MVP. It is ready since 2026-12-26 and switched off. As long as it is off, everything is free. The payment service is Stripe.

| ID | Rule |
|---|---|
| BR-PRE-001 | Cubiland has a free plan and Premium. Premium is a subscription that is paid every month or every year. |
| BR-PRE-002 | Access to restricted content and features depends on the user's current entitlement. |
| BR-PRE-003 | **Decided 2026-12-26:** Four things belong to Premium: the courses that need it (BR-PRE-011), the videos of the lessons (BR-PRE-012), the comparison of the months in the statistics (FR-STA-009), and two of the three weekly challenges. Everything else is free, also the beginner course, the timer, the solve history, the best times, the community and the shop. |
| BR-PRE-004 | Premium status must be based on trusted subscription or entitlement data, not a client-provided flag. |
| BR-PRE-005 | **Decided 2026-12-26:** A cancelled subscription lasts until the end of the time that is paid for. If a payment fails, Premium stays while Stripe tries it again, and ends when Stripe gives up. Refunds are made by hand at Stripe and are **TBD**. |
| BR-PRE-006 | Premium must not be assumed to grant gameplay advantages through cosmetic purchases. |
| BR-PRE-007 | **Decided 2026-12-26:** With Premium, the two other challenges count from the week in which the subscription began. Coins that were earned stay after it ends. |
| BR-PRE-008 | **Decided 2026-12-26:** Nothing is deleted when Premium ends. The months are shown again and the courses go on as soon as it is back. |
| BR-PRE-009 | **Decided 2026-12-26:** Deleting an account ends its subscription at once. If Stripe cannot be reached, the account is not deleted either, so that nobody pays for an account that is gone. |
| BR-PRE-010 | **Decided 2026-12-26:** Nobody can have two subscriptions at the same time. There is no trial period. |
| BR-PRE-011 | **Decided 2026-12-26:** A course belongs to Premium as a whole, because its lessons are completed one by one. These are Full CFOP and Advanced F2L; the beginner course stays free. Everyone can see what is in a course that needs Premium, but its lessons open only with it. Administrators can change which courses need it. |
| BR-PRE-012 | **Decided 2026-12-26:** The videos of all lessons belong to Premium, also those of the free courses. The text of a free lesson and the cube beside it stay free. |

The design names 4.99 € a month and 49.90 € a year. The real prices are those at Stripe, and the pages show them from there.

## 12. Challenges and Competitions

| ID | Rule |
|---|---|
| BR-CHL-001 | Challenges must have published participation conditions before users can join. |
| BR-CHL-002 | **Decided 2026-12-26:** Every week has three challenges, which are the same for everyone. Each asks for something to be done often enough: solves to save, days with a solve, algorithms or different cases to time, or drills to finish. Four sets of challenges take turns. |
| BR-CHL-003 | **Decided 2026-12-26:** A week begins on Monday at midnight in UTC, and its days are those in UTC. Only what was done within the week counts, and nothing has to be joined. |
| BR-CHL-004 | **Decided 2026-12-26:** A completed challenge brings 20 coins, also when the user only comes back after the week. It is credited when the user next opens the page of the challenges or the shop, and stays completed from then on, also when a solve is deleted. |
| BR-CMP-001 | Competitions must define eligibility, timing, result validation, and ranking rules before launch. |
| BR-CMP-002 | **Decided 2026-12-26:** Times are what users have saved themselves, whether measured, typed in or imported. Nobody checks them, and the pages that rank them say so. Solves under 2.50 seconds are left out of every ranking, because nobody has ever been that fast; most often the timer was stopped by accident. Whoever is not honest can be reported like any other profile (section 13). |
| BR-CMP-003 | **Decided 2026-12-26:** There are leaderboards for the best single, Ao5, Ao12 and Ao100, and for the stars. They hold all users with a visible profile and cover all time. |
| BR-CMP-004 | **Decided 2026-12-26:** Users with the same value share a place, and the places after it are left out: 1, 1, 3. A leaderboard shows the first hundred places, and to signed-in users their own. |
| BR-CMP-005 | **Decided 2026-12-26:** The places are renewed every hour, and those of a user when they look at a leaderboard. A profile that is no longer visible leaves the leaderboards at once. |
| BR-CMP-006 | **Decided 2026-12-26:** Every week has a competition with five scrambles of the 3×3×3, which are the same for everyone. It has the same weeks as the challenges, and every user can take part once. The scrambles are drawn at random when the first user begins, so nobody knows them before. |
| BR-CMP-007 | **Decided 2026-12-26:** The five solves are done in order, and a scramble is shown only after the solve before it is saved. A saved solve cannot be changed or repeated. The user gives the penalty before saving. Solves under 2.50 seconds are not accepted and are repeated. |
| BR-CMP-008 | **Decided 2026-12-26:** The average of five decides, without the best and the worst solve. One DNF is the worst solve, and with two the average is a DNF, which comes after every time. Of equal averages the one with the better best solve comes first. |
| BR-CMP-009 | **Decided 2026-12-26:** Only those who have done all five solves and have a visible profile get a place. The results of earlier weeks stay. Solves of a competition are not part of the user's sessions and statistics. |

## 13. Community Rules

| ID | Rule |
|---|---|
| BR-COM-001 | Community features, if released, must operate under published community rules. They stand at `/rules`. |
| BR-COM-002 | **Decided 2026-12-26:** Signed-in users can report a public profile and say what is wrong with it. Messages follow BR-COM-008. Administrators read the reports in the admin panel and dismiss them or hide the profile. A hidden profile is seen by its owner alone and not by friends. The owner is told so and cannot undo it. Blocking other users and closing accounts are **TBD**. |
| BR-COM-003 | **Decided 2026-12-26:** Only users with a visible profile (public and not hidden) appear anywhere to others, except to their friends. A report is deleted when an administrator has dealt with it, or with the account of either user. |
| BR-COM-004 | **Decided 2026-12-26:** Two users are friends once both have agreed. Friends compare their best times and their stars, and see each other's profile, also when it is private. Whoever asks someone to be their friend shows them their own profile with that. |
| BR-COM-005 | **Decided 2026-12-26:** Every user has a link to invite friends. Whoever opens it sees the picture and the names of its owner, and becomes a friend by agreeing. The owner can replace the link at any time, and the old one then no longer works. Without the link, only users with a visible profile can be asked. |
| BR-COM-006 | **Decided 2026-12-26:** Either of two friends can end the friendship, which ends it for both. The other one is not told, and neither is someone whose request was refused. A user can have added 200 others at most. |
| BR-COM-007 | **Decided 2026-12-26:** The chat has two rooms, "General" and "Questions". Signed-in users read them, and only users with a visible profile can write, because everyone sees who wrote a message. A message is plain text with 500 characters at most and cannot be changed. It is deleted after 90 days. |
| BR-COM-008 | **Decided 2026-12-26:** The author can delete a message, and administrators can delete any. Users can report the messages of others. A report keeps a copy of the message, so that deleting it does not hide what was in it. The messages of a hidden profile are not shown. |
| BR-COM-009 | **Decided 2026-12-26:** The chat is switched off until someone reads the reports regularly. Who that is and how fast they answer are **TBD**. |

## 14. Content and Notifications

| ID | Rule |
|---|---|
| BR-CNT-001 | Learning content must be approved and published before being made available to users. |
| BR-CNT-002 | **Decided 2026-12-26:** Administrators write the speedcubing news in the admin panel, in their own words and without pictures of others. An article names the page that the news is from, unless it is about Cubiland itself. Everyone can read a published article, also without an account. It keeps its address and its date when it is changed, or withdrawn and published again. How often there are news is **TBD**. |
| BR-CNT-003 | **Decided 2026-12-27:** Lesson reminders are emails and are off until a user turns them on. The user chooses the days of the week and the time, which is that of the time zone they were in. On a device in another zone they can change to that one, which never happens by itself. The email names the next lesson, by the same rule as the overview. |
| BR-CNT-004 | **Decided 2026-12-27:** No reminder comes on a day on which the user has already begun or completed a lesson, nor when they have no lesson left. Lessons that need Premium do not count for users without it. A reminder that would be more than three hours late is left out. |
| BR-CNT-005 | **Decided 2026-12-27:** Every reminder has a link that turns the reminders off without signing in. If five in a row bring the user to no lesson, the reminders turn themselves off, and the fifth says so. |

## 15. Open Decisions Register

| Decision ID | Topic | Current state |
|---|---|---|
| DEC-001 | CFOP versus Full CFOP scope | **Decided 2026-11-22** | Both excluded from MVP. |
| DEC-002 | Lesson Reminders schedule, cadence, and notification channels | **Decided 2026-12-27** — see BR-CNT-003 to BR-CNT-005. |
| DEC-003 | Stars earning formula and leaderboard impact | **Decided 2026-12-26** — see BR-STR-003 to BR-STR-005. |
| DEC-005 | Currency earning/spending rules | **Decided 2026-12-26** — see section 8 |
| DEC-006 | Achievement catalogue and rewards | **Decided 2026-12-26** — see section 9 |
| DEC-007 | Level and XP model | **Decided 2026-12-26** — see BR-LVL-002 and BR-LVL-003 |
| DEC-008 | Free/Premium feature matrix | **Decided 2026-12-26** — see BR-PRE-003. |
| DEC-009 | Statistics included in Free and Premium | **Decided 2026-12-26** — see BR-PRE-003. |
| DEC-010 | Shop catalogue and prices | **Decided 2026-12-26** — see section 10 |
| DEC-011 | Solve penalties and DNF treatment | **Decided 2026-12-23** | Stored per BR-SLV-003: `NONE`, `PLUS_TWO`, `DNF` enum with the raw measured duration preserved. Counted in statistics per section 6.1. |
| DEC-012 | Competition and leaderboard rules | **Decided 2026-12-26** — see BR-CMP-002 to BR-CMP-009. |
| DEC-013 | Challenge formats and rewards | **Decided 2026-12-26** — see BR-CHL-002 to BR-CHL-004. |
| DEC-014 | Community moderation policy | **Partly decided 2026-12-26** — see BR-COM-002 and BR-COM-008. Who moderates the chat, and blocking other users, are TBD. |
| DEC-015 | Initial languages | **Partly decided 2026-12-27** — English, see FR-I18N-001 to FR-I18N-004. Which languages follow is TBD. |
| DEC-016 | Subscription provider and lifecycle policy | **Decided 2026-12-26** — Stripe, see BR-PRE-005 to BR-PRE-010. Refunds and taxes are TBD. |
| DEC-017 | Admin panel scope | **Decided 2026-12-22** | Excluded from MVP. |
| DEC-018 | Timer scramble source | **Decided 2026-12-22** | Generated in the browser with cubing.js. |
| DEC-019 | MVP course content source | **Decided 2026-12-22** | Repository files loaded with a backend import command. |
| DEC-020 | Course access without an account | **Decided 2026-12-22** | Visitors can see published courses and their lesson lists. Opening a lesson requires an account. |
| DEC-021 | Timer access without an account | **Decided 2026-12-22** | Visitors can use the timer. Their solves stay in the open page, are gone after a reload and are not moved into an account. |

**Document status:** Initial Draft.
