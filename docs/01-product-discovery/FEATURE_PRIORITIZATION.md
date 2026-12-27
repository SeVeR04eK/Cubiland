# Feature Prioritization

**Document status:** Product feature inventory and prioritization  
**Version:** 1.1  
**Last updated:** 2026-12-22  
**Author:** Andrii Severyn

## 1. Purpose and Prioritization Model

This document records the planned Cubiland feature set and its current priority, MVP inclusion, and Free/Premium treatment.

The priority levels are:

- **Must-have** — considered essential to the intended product experience.
- **Should-have** — important to the product, but not necessarily required for the first release.
- **Nice-to-have** — adds value and may be delivered after the core experience is established.

Priority, MVP inclusion, and Premium availability are separate attributes. A feature can be Must-have while its MVP status or subscription treatment remains undecided.

The table preserves the current product decisions and original prioritization. Unresolved items are recorded as open product decisions rather than silently assigned a value.

## 2. Feature Inventory

### 2.1 User Profile

- **Description:** User registration, authentication, and profile functionality. Users can sign in and retain their learning and solving data.
- **User value:** Preserve personal progress and provide a consistent account across sessions.
- **Priority:** Must-have
- **MVP:** Yes
- **Premium:** No

### 2.2 3×3×3 Beginner Course

- **Description:** Beginner course covering a basic solving method and cube notation.
- **User value:** Provide a structured starting point for learning to solve the Rubik's Cube.
- **Priority:** Must-have
- **MVP:** Yes
- **Premium:** No

### 2.3 3×3×3 CFOP

- **Description:** Course content covering the CFOP advanced solving method.
- **User value:** Help users progress beyond beginner solving.
- **Priority:** Should-have
- **MVP:** **No** — CFOP is explicitly excluded from the MVP.
- **Premium:** TBD for future release
- **Decision confirmed 2026-11-22:** CFOP is not part of the MVP and will be considered for a later phase.

### 2.4 Other Courses

- **Description:** Additional solving methods and courses for other twisty puzzles.
- **User value:** Expand the range of learning opportunities available on the platform.
- **State:** The timer has sessions for the 2×2×2 and the 4×4×4. There are no courses for them yet.
- **Priority:** Nice-to-have
- **MVP:** No
- **Premium:** TBD

### 2.5 Lesson Reminders

- **Description:** Scheduled reminder functionality that notifies users to take their lessons on a recurring, cron-style basis.
- **User value:** Support regular learning habits by reminding users to return to their lessons.
- **Priority:** Should-have
- **MVP:** No
- **Premium:** No
- **Decided 2026-12-27:** Users who want it get an email on the days and at the time that they choose. The rules are in BR-CNT-003 to BR-CNT-005 in `../02-requirements/BUSINESS_RULES.md`.

### 2.6 Full CFOP

- **Description:** Full CFOP learning content. The initial feature notes associate this item with an approximate sub-20 solving goal.
- **User value:** Support advanced method learning and continued performance improvement.
- **Priority:** Must-have
- **MVP:** **No** — Full CFOP is explicitly excluded from the MVP.
- **Premium:** Yes. **Decided 2026-12-26:** its lessons need Premium once Premium is switched on.
- **Decision confirmed 2026-11-22:** Full CFOP is not part of the MVP and will be considered for a later phase.

### 2.7 Timer

- **Description:** Speedcubing timer for recording solving times during practice.
- **User value:** Measure performance and support regular training.
- **Priority:** Must-have
- **MVP:** Yes
- **Premium:** No

### 2.8 Statistics and Analysis

- **Description:** Statistics and analysis of recorded solving results.
- **User value:** Help users understand performance, identify trends, and track improvement.
- **Priority:** Must-have
- **MVP:** Yes
- **Premium:** Partly. **Decided 2026-12-26:** comparing the months belongs to Premium, and everything else is free.

### 2.9 Community Chat

- **Description:** Chat rooms and the ability to invite friends and communicate. Users can invite friends and compare their times since 2026-12-26. The chat is ready and waits to be switched on.
- **User value:** Enable social interaction and community participation.
- **Priority:** Nice-to-have
- **MVP:** No
- **Premium:** No

### 2.10 Tasks and Challenges

- **Description:** Optional tasks and challenges, including competitive activities such as solving a set of OLL cases as quickly as possible.
- **User value:** Add variety, motivation, and friendly competition to regular practice.
- **Priority:** Nice-to-have
- **MVP:** No
- **Premium:** Partly. **Decided 2026-12-26:** one of the three weekly challenges is free. Competitions are free.
- **Decided 2026-12-26:** Every week has three challenges for everyone, which bring coins. The rules are in `../02-requirements/BUSINESS_RULES.md`, section 12.

### 2.11 Video Lessons

- **Description:** Video-based learning materials for algorithms and visual explanations.
- **User value:** Provide visual support for learning solving methods and algorithms.
- **Priority:** Should-have
- **MVP:** No
- **Premium:** Yes
- **Decided 2026-12-26:** A video is not filmed. A cube does the moves of the lesson, and the text runs along as captions. The rules are in BR-LRN-010 and BR-PRE-012 in `../02-requirements/BUSINESS_RULES.md`.

### 2.12 Scramble of the Day

- **Description:** A daily scramble activity using a shared scramble, with easy/best variants referenced in the initial plan.
- **User value:** Create a recurring activity and encourage users to practice regularly.
- **Priority:** Nice-to-have
- **MVP:** No
- **Premium:** No

### 2.13 Languages

- **Description:** Multiple interface and content languages.
- **User value:** Make Cubiland accessible to users who prefer languages other than the default language.
- **Priority:** Nice-to-have
- **MVP:** No
- **Premium:** No

### 2.14 News of the Speedcubing World

- **Description:** News and updates about speedcubing competitions, records, and community events. Administrators can write them since 2026-12-26.
- **User value:** Keep users informed about the wider speedcubing community.
- **Priority:** Nice-to-have
- **MVP:** No
- **Premium:** No

### 2.15 Premium Lessons

- **Description:** Additional lessons and learning content available through Premium access.
- **User value:** Expand learning opportunities for subscribers.
- **Priority:** Should-have
- **MVP:** No
- **Premium:** Yes. **Decided 2026-12-26:** whole courses belong to Premium: Full CFOP and Advanced F2L.

### 2.16 In-game Currency

- **Description:** Virtual currency awarded occasionally for selected achievements or milestones. Users can spend earned currency in the in-platform shop.
- **User value:** Provide an additional reward loop and support cosmetic personalization.
- **Priority:** Nice-to-have
- **MVP:** No
- **Premium:** No. **Decided 2026-12-26:** everyone earns coins. Premium only adds the coins of two more challenges a week.
- **Product rule:** Currency is separate from stars. It is intended for cosmetic purchases and does not provide gameplay or learning advantages.

### 2.17 Shop

- **Description:** In-platform shop where users can spend earned in-game currency on cosmetic items, such as interface themes, profile decorations, and timer appearance customizations.
- **User value:** Allow users to personalize their experience and enjoy optional rewards.
- **Priority:** Nice-to-have
- **MVP:** No
- **Premium:** No
- **Product rule:** Cosmetic purchases are for personalization and do not provide gameplay advantages.

### 2.19 Competitions

- **Description:** Weekly and other speedcubing competitions.
- **User value:** Provide competitive activities and additional motivation.
- **Priority:** Nice-to-have
- **MVP:** No
- **Premium:** No
- **Decided 2026-12-26:** Every week has a competition with five solves of the 3×3×3. The rules are in `../02-requirements/BUSINESS_RULES.md`, section 12.

### 2.20 Settings

- **Description:** User settings. The initial plan specifically references language selection.
- **User value:** Allow users to configure their platform experience.
- **Priority:** Must-have
- **MVP:** **Partial** — Only essential settings are included in the MVP.
- **Premium:** No
- **Note:** The MVP includes only a limited set of the most important settings. Comprehensive settings will be defined for future releases.

### 2.21 Stars

- **Description:** Stars are earned through defined learning or practice activities and recognize milestone completion.
- **User value:** Make learning achievements visible and encourage continued progress.
- **Priority:** Should-have
- **MVP:** No
- **Premium:** No plan restriction currently specified
- **Product rule:** Stars are an achievement/score metric and are not spendable currency.

### 2.22 Leaderboard

- **Description:** Optional ranking display showing top solvers or learners based on star counts or solve times.
- **User value:** Provide optional competitive comparison and motivation.
- **Priority:** Nice-to-have
- **MVP:** No
- **Premium:** No
- **Decided 2026-12-26:** There are leaderboards for the best times and for the stars. The rules are in `../02-requirements/BUSINESS_RULES.md`, section 12.

### 2.23 Achievements

- **Description:** Milestones that recognize notable user accomplishments. Selected achievements may award in-game currency.
- **User value:** Recognize progress and provide occasional rewards for meaningful milestones.
- **Priority:** Should-have
- **MVP:** No
- **Premium:** No plan restriction currently specified

### 2.24 Admin Panel

- **Description:** Administrative interface for managing courses, lessons, and media inside the application, and for seeing how often the site is visited.
- **User value:** Allow administrators to maintain learning content without developer involvement.
- **Priority:** Should-have
- **MVP:** No
- **Premium:** No

## 3. Consolidated Feature Matrix

| Feature | Priority | MVP | Premium |
|---|---|---|---|
| User Profile | Must-have | Yes | No |
| 3×3×3 Beginner Course | Must-have | Yes | No |
| 3×3×3 CFOP | Should-have | **No** | TBD |
| Other Courses | Nice-to-have | No | TBD |
| Lesson Reminders | Should-have | No | No |
| Full CFOP | Must-have | **No** | Yes |
| Timer | Must-have | Yes | No |
| Statistics and Analysis | Must-have | Yes | Partly |
| Community Chat | Nice-to-have | No | No |
| Tasks and Challenges | Nice-to-have | No | Partly |
| Video Lessons | Should-have | No | Yes |
| Scramble of the Day | Nice-to-have | No | No |
| Languages | Nice-to-have | No | No |
| News of the Speedcubing World | Nice-to-have | No | No |
| Premium Lessons | Should-have | No | Yes |
| In-game Currency | Nice-to-have | **No** | No |
| Shop | Nice-to-have | No | No |
| Competitions | Nice-to-have | No | No |
| Settings | Must-have | **Partial** | No |
| Stars | Should-have | No | No |
| Leaderboard | Nice-to-have | No | No |
| Achievements | Should-have | No | No |
| Admin Panel | Should-have | **No** | No |

## 4. Open Product Decisions

The following decisions will be resolved during Requirements Engineering. Where a decision has already been made, it is noted with the date.

| # | Decision | Status | Note |
|---|---|---|---|
| 1 | Final name, schedule, and behavior of Lesson Reminders | **Decided 2026-12-27** | Emails on the days that the user chooses. |
| 2 | Relationship between the 3×3×3 CFOP course and Full CFOP | **Decided 2026-11-22** | Both are excluded from MVP and planned for future phases. |
| 3 | Meaning of the original `Inc.` notation and exact CFOP MVP scope | **Decided 2026-11-22** | CFOP is excluded from MVP. |
| 4 | Free/Premium division for Statistics and Analysis | **Decided 2026-12-26** | Only comparing the months belongs to Premium. |
| 5 | Free/Premium availability of Tasks and Challenges | **Decided 2026-12-26** | One of three weekly challenges is free. |
| 6 | Free/Premium availability and earning rules for In-game Currency | **Decided 2026-12-26** | Free; see `../02-requirements/BUSINESS_RULES.md`, sections 8 and 11. |
| 7 | Free/Premium treatment of the Shop | **Decided 2026-12-26** | Free. Cosmetic-only; no gameplay advantages. |
| 8 | Meaning of the `50/50` MVP notation for Settings | **Decided 2026-11-22** | Only essential settings included in MVP. |
| 9 | Star-awarding rules | Open | Stars are a score metric, not spendable currency. |
| 10 | Achievement conditions and which achievements grant currency | Open | Selected achievements may grant currency. |
| 11 | Initial cosmetic item categories in the Shop | Open | Themes, profile decorations, timer appearance. The light and the dark theme are free and stand in the settings. |
| 12 | Relationship between levels, stars, achievements, and any XP system | Open | |
| 13 | Whether the Shop, Stars, and Achievements are part of the first release or later releases | **Decided 2026-11-22** | Stars, Achievements, Currency, and Shop are excluded from MVP. |
| 14 | Leaderboard ranking metric and anti-cheat requirements | **Decided 2026-12-26** | Best times and stars, each on a leaderboard of its own. See `BUSINESS_RULES.md`, section 12. |
| 15 | Whether the Admin Panel is part of the first release | **Decided 2026-12-22** | Excluded from MVP. |

## 5. Prioritization Principles

Feature prioritization will consider:

- **User value:** The problem the feature solves.
- **Product value:** Its contribution to the overall learning and training experience.
- **Business value:** Its contribution to acquisition, engagement, retention, or monetization.
- **Implementation effort:** Expected development complexity.
- **Dependencies:** Capabilities required before the feature can work.
- **Evidence:** User research and product validation supporting the priority.
- **Release target:** MVP, post-MVP, or a later release.

The current priority classifications are retained as the product's starting point. Any future changes should be based on explicit product decisions and supporting evidence.
