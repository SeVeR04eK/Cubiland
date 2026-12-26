# User Stories

## 1. Document Information

| Field | Value |
|---|---|
| Product | Cubiland |
| Phase | Requirements Engineering |
| Status | Updated Draft |
| Version | 0.2 |
| Last Updated | 2026-12-22 |
| Author | Andrii Severyn |

## 2. Purpose and Format

User stories describe product needs from the perspective of a user or system actor. They are not implementation instructions.

Standard format:

> As a [type of user], I want [capability], so that [benefit].

Priority labels:
- **Must:** required for the agreed MVP or essential product integrity.
- **Should:** important, but can be scheduled after Must items.
- **Could:** useful if capacity and scope allow.
- **TBD:** priority or release assignment has not been confirmed.

Priorities below are provisional and must be reconciled with the approved Phase 1 prioritisation.

## 3. Account and Profile

| ID | User story | Priority |
|---|---|---|
| US-ACC-01 | As a visitor, I want to create an account so that I can use personalised Cubiland features. | Must |
| US-ACC-02 | As a registered user, I want to sign in securely so that I can access my account. | Must |
| US-ACC-03 | As a registered user, I want to recover access to my account so that I am not permanently locked out if I lose my credentials. | Should |
| US-ACC-04 | As a registered user, I want to view and update my profile so that my account information remains accurate. | Must |
| US-ACC-05 | As a registered user, I want to manage my preferences so that Cubiland behaves according to my choices. | TBD |
| US-ACC-06 | As a registered user, I want to sign out so that I can end my authenticated session. | Must |

## 4. Courses and Lessons

| ID | User story | Priority |
|---|---|---|
| US-LRN-01 | As a beginner, I want to follow a structured 3×3×3 beginner course so that I can learn to solve the cube step by step. | Must |
| US-LRN-02 | As a learner, I want to see course structure and my progress so that I know what I have completed and what comes next. | Must |
| US-LRN-03 | As a learner, I want to open individual lessons so that I can study one topic at a time. | Must |
| US-LRN-04 | As a learner, I want to resume a course so that I can continue from my previous progress. | Should |
| US-LRN-05 | As a developing speedcuber, I want to access more advanced methods such as CFOP so that I can progress beyond beginner solving. | Post-MVP | **Decision 2026-11-22:** CFOP is excluded from MVP. |
| US-LRN-06 | As a learner, I want to access video lessons where available so that I can learn through demonstrations. | Should |
| US-LRN-07 | As a learner, I want to know whether content is included in my plan so that I understand access requirements before opening it. | Must |

## 5. Algorithms and Practice

| ID | User story | Priority |
|---|---|---|
| US-ALG-01 | As a learner, I want to view an algorithm with its notation so that I can understand how to perform it. | Should |
| US-ALG-02 | As a learner, I want to practise algorithms so that I can improve recognition and execution. | Should |
| US-ALG-03 | As a learner, I want to repeat an exercise so that I can practise until I feel confident. | Should |
| US-ALG-04 | As a speedcuber, I want to organise algorithm practice around a method or category so that I can focus on a specific skill. | TBD |

## 6. Timer and Solve Records

| ID | User story | Priority |
|---|---|---|
| US-TMR-01 | As a speedcuber, I want to use an integrated timer so that I can measure my solves without leaving Cubiland. | Must |
| US-TMR-02 | As a speedcuber, I want completed solves to be saved so that I can review my practice history. | Must |
| US-TMR-03 | As a speedcuber, I want to view my solve history so that I can inspect previous results. | Must |
| US-TMR-04 | As a speedcuber, I want to correct or remove an incorrect solve record where permitted so that my history remains accurate. | Should |
| US-TMR-05 | As a speedcuber, I want solve records to include relevant metadata so that statistics can be calculated correctly. | TBD |

## 7. Statistics and Analysis

| ID | User story | Priority |
|---|---|---|
| US-STA-01 | As a speedcuber, I want to see basic statistics for my solves so that I can understand my current performance. | Must |
| US-STA-02 | As a speedcuber, I want to review performance over time so that I can identify improvement or regression. | Must |
| US-STA-03 | As a speedcuber, I want to filter statistics by a relevant period or session so that I can analyse a specific part of my practice. | Should |
| US-STA-04 | As a user, I want to understand which statistics are available on my plan so that I know what Premium adds. | TBD |

## 8. Progression and Gamification

**Decision confirmed 2026-11-22:** Stars, achievements, progression levels, and leaderboards are explicitly excluded from the MVP. Stars, achievements and levels are built since 2026-12-26; the other stories in this section are retained for future phase planning.

| ID | User story | Priority |
|---|---|---|
| US-GAM-01 | As a user, I want to earn stars for eligible accomplishments so that my achievements and progress are recognised. | Post-MVP |
| US-GAM-02 | As a user, I want to view my achievements so that I can understand which milestones I have reached. | Post-MVP |
| US-GAM-03 | As a user, I want to receive in-game currency for selected milestones so that I can obtain cosmetic items. | Post-MVP |
| US-GAM-04 | As a user, I want to see my level and progression so that I understand my development in Cubiland. | Post-MVP |
| US-GAM-05 | As a competitive user, I want stars to contribute to leaderboards according to published rules so that rankings are understandable. | Post-MVP |
| US-GAM-06 | As a user, I want rewards to be granted only once for the same eligible event so that reward balances remain fair and accurate. | Post-MVP |

## 9. Cosmetic Shop

**Decision confirmed 2026-11-22:** The cosmetic shop is explicitly excluded from the MVP. The stories in this section are retained for future phase planning.

| ID | User story | Priority |
|---|---|---|
| US-SHP-01 | As a user, I want to browse cosmetic items so that I can personalise my Cubiland experience. | Post-MVP |
| US-SHP-02 | As a user, I want to purchase an available cosmetic item with in-game currency so that I can use my earned rewards. | Post-MVP |
| US-SHP-03 | As a user, I want to see my currency balance and item ownership so that I can make informed purchases. | Post-MVP |
| US-SHP-04 | As a user, I want cosmetic purchases not to affect gameplay advantages so that progression remains fair. | Post-MVP |

## 10. Challenges, Competitions, and Community

| ID | User story | Priority |
|---|---|---|
| US-CHL-01 | As a user, I want to view available challenges so that I can find additional practice goals. | Could |
| US-CHL-02 | As a user, I want to participate in eligible challenges so that I can test my skills. | Could |
| US-CMP-01 | As a competitive speedcuber, I want to participate in competitions so that I can compare results under defined rules. | TBD |
| US-CMP-02 | As a user, I want to view leaderboards so that I can compare eligible results with other users. | TBD |
| US-COM-01 | As a user, I want to participate in community discussions so that I can interact with other speedcubers. | Could |
| US-COM-02 | As a community member, I want to report inappropriate content so that community spaces can be moderated. | TBD |

## 11. Content Discovery and Localisation

| ID | User story | Priority |
|---|---|---|
| US-DIS-01 | As a user, I want to see a Scramble of the Day so that I have a simple daily practice prompt. | Could |
| US-DIS-02 | As a user, I want to read speedcubing news so that I can follow relevant developments. | Could |
| US-I18N-01 | As a user, I want to use Cubiland in a supported language so that I can understand the platform. | TBD |

## 12. Premium and Subscription

**Decision confirmed 2026-11-22:** Premium subscriptions and payment integration are explicitly excluded from the MVP. The stories in this section are retained for future phase planning. The provisional preferred payment solution for a future monetization phase is Stripe with Stripe Billing.

| ID | User story | Priority |
|---|---|---|
| US-PRE-01 | As a user, I want to understand the differences between Free and Premium so that I can decide whether Premium is useful to me. | Post-MVP |
| US-PRE-02 | As a Premium user, I want access to the content and features included in my active entitlement so that I receive the benefits of my subscription. | Post-MVP |
| US-PRE-03 | As a subscriber, I want my access status to reflect subscription changes so that entitlements remain accurate. | Post-MVP |
| US-PRE-04 | As a user, I want to manage or cancel my subscription through the supported billing process so that I remain in control of recurring payments. | Post-MVP |

## 13. Administration

| ID | User story | Priority |
|---|---|---|
| US-ADM-01 | As an administrator, I want to create and update course content so that learning materials can be maintained. | Post-MVP |
| US-ADM-02 | As an administrator, I want to manage algorithms and exercises so that practice content remains accurate. | Post-MVP |
| US-ADM-03 | As an administrator, I want to publish or unpublish content so that users see only approved material. | Post-MVP |
| US-ADM-04 | As an administrator, I want administrative actions to be restricted by permissions so that platform operations remain controlled. | Post-MVP |

## 14. Cross-Cutting Stories

| ID | User story | Priority |
|---|---|---|
| US-CROSS-01 | As a user, I want clear feedback when an action succeeds or fails so that I understand the system state. | Must |
| US-CROSS-02 | As a user, I want my learning progress and solve records to persist across sessions so that I can continue on a later visit. | Must |
| US-CROSS-03 | As a user, I want my personal data to be handled securely so that my account is protected. | Must |
| US-CROSS-04 | As a user, I want the experience to be usable on supported device sizes so that I can access Cubiland on my devices. | TBD |

## 15. Story Notes

- Priority and release assignment are provisional.
- A story marked TBD requires a product decision before implementation planning.
- Stories should be split into smaller stories when they cannot be delivered and tested as one coherent increment.
- Technical tasks should be derived from approved stories and requirements, not substituted for user needs.
- Acceptance criteria are maintained separately in `ACCEPTANCE_CRITERIA.md`.

**Document status:** Initial Draft.
