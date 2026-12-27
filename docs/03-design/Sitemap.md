# Cubiland — Sitemap

**Version:** 2.0  
**Status:** Partly implemented; see section 4  
**Last Updated:** 2026-12-24

## 1. Overview

This document defines the information architecture and hierarchical structure of Cubiland.

It describes the platform's main sections, pages, and navigation relationships, as shown in the design of December 2026. The numbers are the numbers of the screens in Figma and in `frontend/design/screens/03-ui-design/`.

## 2. Navigation Structure

| Place | Signed in | Visitor |
|---|---|---|
| Navigation at the top (desktop) | Learn, Algorithms, Practice, Timer, Statistics, Community, Shop | Learn, Algorithms, Practice, Timer, Statistics, Community |
| Right end of the navigation (desktop) | Picture and name, which open the account menu | Sign in, Create account |
| Account menu (desktop) | Profile, Account, Settings, Premium, Install the app, Sign out | – |
| Tab bar at the bottom (phone) | Learn, Algorithms, Timer, Practice, Statistics | Not on the pages drawn so far |
| Account menu (phone) | Overview, Profile and achievements, Community, Shop, Account, Settings, Premium, Install the app, Sign out | – |

From holding the timer until stopping it, no navigation is visible. On a phone, the start page, account access, lessons, drills and the session list have no tab bar.

## 3. Pages

"Phone" says whether the design has a phone version of the page.

### 3.1 Start Page

| Screen | Page | Phone |
|---|---|---|
| 00-01 | Start page for visitors | Yes |

### 3.2 Account Access

| Screen | Page | Phone |
|---|---|---|
| 01-01 | Sign in | Yes |
| 01-02 | Create account | Yes |
| – | You have an account (`/login/google`), where the password connects it with Google, built from 01-01 | No |
| – | Choose a username (`/register/google`), for new users who come from Google, built from 01-02 | No |
| 01-03 | Forgot password (request a reset email) | No |
| 01-03 | New password (`/reset-password?token=...`, opened from the reset email) | No |
| 01-04 | Check your email | No |
| 01-05 | Email confirmed (`/verify-email?token=...`, opened from the verification email) | No |
| 01-06 | Link expired | No |
| – | New email in use (`/confirm-email?token=...`, opened from the email to the new address), built from 01-05 | No |
| 02-02 | Starting point (how fast the user solves a cube) | Yes |
| 02-03 | Ready to begin | No |

### 3.3 Overview

| Screen | Page | Phone |
|---|---|---|
| 03-01 | Overview: next lesson, last 12 solves, own numbers, practice from the lessons | Yes |

### 3.4 Learn

| Screen | Page | Phone |
|---|---|---|
| 04-01 | Courses | Yes |
| 04-02 | Course with its lessons; a separate version for visitors | Yes |
| 04-03 | Lesson | Yes |
| 04-04 | Lesson complete | Yes |

### 3.5 Algorithms

| Screen | Page | Phone |
|---|---|---|
| 05-01 | Algorithms: 21 PLL and 57 OLL cases, with search and filters | Yes |
| 05-02 | One algorithm | Yes |

### 3.6 Practice

| Screen | Page | Phone |
|---|---|---|
| 06-01 | Practice: the list of drills | Yes |
| 06-02 | Drill: question, right answer, result | Question only |

### 3.7 Timer

| Screen | Page | Phone |
|---|---|---|
| 06-03 | Timer with scramble, session and averages | Yes |
| 06-03 | Sessions: use, rename, delete, create | Yes |
| 06-04 | Result of a solve | Yes |

### 3.8 Statistics

| Screen | Page | Phone |
|---|---|---|
| 07-03 | Performance: trend, best times, where the times land | Yes |
| 07-03 | The solves of a best average | No |
| 07-01 | Solve history | Yes |
| 07-02 | Solve details; on a desktop a solve opens inside the history | Yes |

### 3.9 Profile and Account

| Screen | Page | Phone |
|---|---|---|
| 08-01 | Profile with achievements | Yes |
| 08-02 | Coins | No |
| 08-03 | Stars and level | No |
| 08-05 | Account: email, username, password, plan, activity, lesson reminders, signing out, signed-in devices, downloading data, deleting the account | Account menu only |
| 08-06 | Edit profile | No |
| – | Change password and change email, built from 08-06 | No |
| 08-07 | Settings ("Timer settings" in the design) | Yes |

### 3.10 Shop and Premium

| Screen | Page | Phone |
|---|---|---|
| 10-01 | Shop: timer digits, mats and sticker sets | Yes |
| 10-02 | Confirm a purchase | No |
| 10-03 | What you own | No |
| 11-02 | Premium | Yes |
| 11-03 | Checkout | No |

### 3.11 When Something Goes Wrong

| Screen | Page | Phone |
|---|---|---|
| 12-01 | Page not found | No |
| 12-02 | Page did not load | No |

## 4. Release Scope

A screen in the design does not mean that the page is part of the first release.

- **Algorithms and the CFOP drills** are marked in the design as planned after the first release. The list of algorithms, the page of one algorithm and all four drills are built, and a fifth one, "Your slowest cases", which is not in the design. Name the case asks for the cases of PLL or of OLL; the design only shows those of PLL. The design has no frames for doing the other drills; they follow the frames of 06-02.
- **CFOP and Full CFOP** are announced in the frame of the catalog and built like the beginner course. Their lessons have several cases each, for which the design has no frame: a picture of each stands in the text, and the cube shows the one that the reader chooses.
- **Coins and the shop** (08-02 and 10-01 to 10-03) are built. The design only has a phone frame for 10-01; the other pages follow it. While an item is tried on the timer, a line above the timer says so and leads back.
- **Premium** (11-02 and 11-03) is built and switched off. While it is off, its pages do not exist, and neither do its places in the account menu and on the account page. The table in the design is a sample; the page lists what is really in each plan, with the names of the courses. A lesson that needs Premium asks the question of 13-01. The design has no phone frame for the checkout, which follows 11-02 there, and none for the page after a payment, which stands at the address of the checkout.
- **Achievements, stars and levels** (08-01 and 08-03) are built. The design draws six achievements; the other eight follow them, each with a pattern of its own. "Next ones" lists only the next achievement of each kind.

- **The starting point** (02-02 and 02-03) is asked once, before the overview of an account without a solve and without a started lesson. 02-03 is only drawn for someone who cannot solve a cube yet; the other answers use the same page with another first step, and "12 seconds or less" goes straight to the timer.
- **Installing the app** has no frame. "Install the app" stands in the account menu only where the browser can do it and has not done it yet. On an iPhone it opens a dialog that explains the way through the Share menu.
- **The admin panel** has no frames and was confirmed as post-MVP on 2026-12-22. It is built from the parts of the other pages: `/admin` lists the courses, `/admin/news` lists the news, `/admin/visits` shows the visits, `/admin/reports` shows the reports about profiles and messages, and the hidden profiles, and a course, a lesson and an article have a page each. Only administrators find it in the account menu; for everyone else its address does not exist.
- **Lesson reminders** have no frame. They are turned on and changed on the account page (08-05), below the activity. The link in an email leads to `/stop-reminders`, which asks before it turns them off, because some mail programs open every link.
- **Public profiles** have no frames. `/people/:username` uses the layout of the account page (08-05): who it is on the mat, the best times and the patterns on the sheet. `/rules` looks like `/privacy`.
- **Community** has no frames. `/community` shows the leaderboards, `/community/competition` the results of the weekly competition, `/community/challenges` the challenges of the week and `/community/friends` the friends of a signed-in user. `/community/chat` has the rooms in which signed-in users write, once the chat is switched on. `/community/news` lists the news once there are some, and `/community/news/:slug` shows an article. An invitation link leads to `/friends`. The solves of the competition are done at `/community/competition/solve`, which looks like the timer. The tab bar of a phone has no room for a sixth place, so users find it in the account menu there, and visitors at the foot of the start page.

## 5. Changes from Version 1.0

- The dashboard is now called Overview.
- The sidebar is replaced by a navigation at the top, and by a tab bar on a phone.
- Solve history moved from Timer to Statistics.
- Profile, account and timer settings are reached through the account menu.
- There is no separate learning progress page. The account page shows the started and finished lessons.

## 6. Future Expansion

Premium adds two courses, the videos of the lessons, the comparison of the months and two of the weekly challenges.

## 7. Information Architecture Reference

**Figma UI Design:** [Cubiland — UI Design](https://www.figma.com/design/koIB4YZF2P1bfkXj0xOpLa/Cubiland-%E2%80%94-UX-UI-Design?node-id=1-845)

**Figma Sitemap:** [Cubiland — Figma Sitemap](https://www.figma.com/design/koIB4YZF2P1bfkXj0xOpLa/Cubiland-%E2%80%94-UX-UI-Design?node-id=2-2&t=kjRGJoPFvCzcoXBv-4)

The Figma sitemap is a draft of 2026-11-11 and was not redrawn. Where it differs, this document and the UI Design page apply.
