# Cubiland Frontend

React single-page app for Cubiland, built with Vite and TypeScript.

## Stack

- **React 19** with **TypeScript 6.0** (strict), bundled by **Vite 8**
- **React Router** for client-side routing
- **TanStack Query** for server state, **Zustand** for shared client state
- **Vitest** with **React Testing Library** and jsdom for tests
- **Playwright** for tests of the whole application in a browser
- **ESLint** and **Prettier** for linting and formatting

TypeScript stays on 6.0 because typescript-eslint does not support 7.x yet.

## Requirements

- Node.js 24.15+ (`.nvmrc` pins 24; 22.22.2+ also works) and npm. Older
  releases fail jsdom's and React Router's engine requirements.
- The backend API running on `http://127.0.0.1:8000` for anything that calls
  the API (see [Backend Getting Started](../docs/getting-started/README.md))

## Getting started

From the `frontend/` directory:

```bash
npm install
npm run dev
```

The dev server runs on <http://localhost:3000>. Port 3000 is fixed
(`strictPort`) because the backend's default `FRONTEND_URL`, used in emailed
`/verify-email` and `/reset-password` links, and its `CORS_ORIGINS` both
expect it. If you run the frontend on another port, update both backend
variables.

### With Docker Compose

The root `docker-compose.yml` also runs the dev server, as the `frontend`
service, so `docker compose up -d` starts the whole stack. From the
repository root:

```bash
docker compose up -d frontend
docker compose logs -f frontend
```

The service mounts this folder for hot reload and proxies `/api` to the `api`
container. It runs `npm ci` on every start, so it picks up lockfile changes
after a restart; its Linux `node_modules` stay in a named volume and never
touch the host folder. File changes are detected by polling
(`DEV_SERVER_POLLING=true`), because Docker Desktop does not forward file
events from Windows or macOS, so hot reload is a little slower than running
`npm run dev` directly. Stop the Compose service before running
`npm run dev` on the host: both use port 3000.

## Scripts

| Script                                    | Purpose                                                 |
| ----------------------------------------- | ------------------------------------------------------- |
| `npm run dev`                             | Start the dev server with hot reload                    |
| `npm run build`                           | Type-check and build the production bundle into `dist/` |
| `npm run preview`                         | Serve `dist/` locally on port 3000                      |
| `npm run typecheck`                       | Type-check app code and `vite.config.ts`                |
| `npm run lint`                            | Run ESLint                                              |
| `npm run format` / `npm run format:check` | Format with Prettier, or check formatting               |
| `npm test` / `npm run test:watch`         | Run Vitest once, or in watch mode                       |
| `npm run test:browser`                    | Test the whole application in Chromium, with Docker     |
| `npm run texts` / `npm run texts:check`   | Collect the texts for translation, or check them        |

CI (`.github/workflows/frontend-ci.yml`) runs lint, the format check,
type-check, the check of the translations, tests, the build and the Docker image
build.

### Browser tests

The tests in `e2e/` cover what only the whole application can show: signing up,
confirming the email, signing in and out, replacing a forgotten password, timing
without a connection, what link previews and search engines read, and whether the
main pages keep to the rules of accessibility that a program can check.
Install the browser once with `npx playwright install chromium`, and keep Docker
running.

`npm run test:browser` builds the production images and starts them with a
database of their own on `https://localhost:8443` (`docker-compose.e2e.yml`).
Emails are written to the log of the API, where the tests read their links.
Afterwards everything is removed. A test also fails when the browser reports an
error, for example because the Content Security Policy blocks something. Traces of
failed tests are in `node_modules/.tmp/e2e/`.

`.github/workflows/browser-tests.yml` runs them for every pull request.

## API access and configuration

The app calls the API at `/api/v1` on its own origin. In development the Vite
dev and preview servers proxy `/api` to the backend; in production Nginx does
the same. Keeping the API same-origin is what lets the browser send the
refresh-token cookie (path `/api/v1/auth`) and lets the app read the CSRF
cookie, exactly as in production.

Copy `.env.example` to `.env.local` to override the defaults:

| Variable             | Default                 | Purpose                                                                                               |
| -------------------- | ----------------------- | ----------------------------------------------------------------------------------------------------- |
| `VITE_API_BASE_URL`  | `/api/v1`               | API base URL used by browser code. Embedded in the bundle, so never put secrets in `VITE_` variables. |
| `API_PROXY_TARGET`   | `http://127.0.0.1:8000` | Where the dev and preview servers send `/api` requests. Not exposed to the browser.                   |
| `SITE_URL`           | `http://localhost:3000` | Address of the site, for the sitemap and link previews. Only the build uses it.                       |
| `DEV_SERVER_POLLING` | unset                   | Set to `true` to detect file changes by polling, for bind mounts that do not forward file events.     |

The proxy target uses `127.0.0.1` rather than `localhost` because Node may
resolve `localhost` to `::1`, while Docker Compose publishes the API on IPv4
only.

### Unexpected errors

`services/errorReports.ts` sends errors that nothing else handles to
`POST /client-errors`: those of the window, and those that a route throws
(`RouteErrorPage`). It leaves out answers of the API and errors of browser
extensions, and sends at most five for each page load.

### Page views

`app/pageViews.ts` tells the API which pages are opened (`POST /page-views`). It
sends the path of a page that stays open for a second, without its query. Name the
parameter of a new route in `CONTENT_PARAMS` if its value says which content the
page shows; the values of all others are left out, because they can belong to a
user.

### Search engines and link previews

Search engines run the app, but messengers and social networks read only the HTML
of a page. So the build writes an HTML file with its own title and description for
every page in `src/app/publicPages.ts`, for example `algorithms/pll-t.html`, and
Nginx serves it at `/algorithms/pll-t`. The plugin `vite/publicPages.ts` does this,
and also writes `sitemap.xml` and `robots.txt`.

- Add a new page for visitors to `src/app/publicPages.ts`. Its title has to be the
  one that the page passes to `usePageTitle`.
- All other addresses get `index.html`, which describes the start page.
- `public/preview.png` is the opening of the start page at 1200 × 630 pixels,
  without the navigation and the buttons. Take it anew when the opening changes.

## Authentication

The identity feature (`src/features/identity`) and the API client
(`src/services/api`) implement sign-in against the backend's `/auth`
endpoints.

**Tokens.** The access token is kept in memory only
(`services/api/accessToken.ts`), never in `localStorage`, `sessionStorage`
or a readable cookie. The refresh token is an HttpOnly cookie scoped to
`/api/v1/auth`, so script never sees it. Next to it the backend sets the
readable `cubiland_csrf` cookie, which the app echoes in the `X-CSRF-Token`
header on `/auth/refresh`, `/auth/logout` and `/auth/logout-all`
(double-submit CSRF).

**API calls.** Use `apiRequest` from `@/services/api`. It sends the bearer
token, parses the backend's error envelope into `ApiError` (with
`fieldError(field)` for validation details), and on a 401 refreshes the
token and retries once. Concurrent 401s share one refresh, and refreshes
are serialized across tabs with a Web Lock: the backend rotates the refresh
token on every use and revokes the whole session if an old one is sent
again.

**Time limits.** A request is aborted after 30 seconds and then counts as a
network failure. Three get two minutes, because the server may complete them
all the same: refreshing the token, signing out on all devices and setting a
new password. For these the wait on screen is shorter (`withDeadline`), and a
late answer is still acted on. When adding a request that changes the session,
pass `timeout: LATE_ANSWER_LIMIT_MS` and handle its late answer.

**Session.** `useAuthStore` holds the session status (`unknown`,
`authenticated`, `anonymous` or `error`) and the current user from
`GET /users/me`. On load, `SessionGate` restores the session from the
refresh cookie before the router renders, so a reload keeps the user signed
in without flashing the sign-in page. When a session cannot be refreshed,
the tab is signed out and the sign-in page says why. Signing in or out in
one tab is mirrored in the others through a `BroadcastChannel`, and the
TanStack Query cache is cleared on every sign-out. When a new access token
belongs to another account, the tab leaves the previous account before it
sends anything with that token.

**Google.** While `GET /features` says that `google_sign_in` is on, `GoogleButton`
asks the API for the address of Google's page and leaves for it. The API leads back
to a page of the app and says in its address what came of it, which
`useGoogleReturn` reads once. New users choose a username at `/register/google`; if
the address has an account, its password connects both at `/login/google`. Nothing
of Google is loaded before the click. The button keeps to Google's rules for its
logo, colours and distances, only its font is ours. Read the page that follows a
sign-in with `pathAfterSignIn`, because anyone can write `from` into an address.

**Routes.** Wrap signed-in pages in the `RequireAuth` layout route; it sends
visitors to `/login` and back to the page afterwards. `RequireGuest` keeps
signed-in users off `/login`, `/login/google`, `/register`, `/register/google`, `/check-email`,
`/resend-verification` and `/forgot-password`; the emailed links
`/verify-email`, `/reset-password` and `/confirm-email` open for everyone.
Route guards only shape the UI; the API enforces authorization on every request.

**Screens.** The pages for signing in, creating an account and the emailed links
are built from the frames 01 in `design/screens/03-ui-design`. `AuthPage` puts
the title and a cube on the mat and the form on the sheet beside it. A form
stays on the page while its request runs and after it fails.

**Frame of the pages.** `AppLayout` in `src/app/layout` frames every page, for
users and for visitors. The navigation stands at the top, and on a phone at the
foot as a tab bar. It lists only destinations that exist: Learn, Timer and
Statistics. The overview is behind the logo, and the account menu has the
account, the timer settings and signing out. A route's `handle` (`PageFrame` in
`pageFrame.ts`) says when the top bar of a phone shows a way back or another
content, and when there is no tab bar.

**Account.** `src/features/profile` holds `/account`, `/account/edit`,
`/account/password`, `/account/email` and `/settings`. The profile is the auth
store's `user`; saving sends only the changed fields to `PATCH /users/me` and
puts the answer back in the store, so the header follows. `ProfileMat` shows the
picture and the names, on the edit page as they are typed. There, `ProfilePicture`
lets the user choose their own picture and `CropDialog` the part to show. The
canvas that they see is what is sent, so the file is small however large the photo
is. `pictureOf` says where the picture of a user is. The email address
comes from `GET /auth/account`. A new password ends every session, so its page
signs the user out and leads to the message that `/reset-password` shows too. A
new address is used once its link is opened on `/confirm-email`; until then the
account page names it. Your activity is `LessonActivity` from the learning
feature: when the user started and finished each lesson, the latest first. Below
it the user signs out here or on every device (`POST /auth/logout-all`).
`SignedInDevices` lists the open sessions and ends one of the others. `YourData`
saves `GET /users/me/data` as a file, and deletes the account once the password is
entered.

**Public profiles.** `PublicProfile` on the account page makes the profile public.
`PersonPage` at `/people/:username` shows what others see: the best times, and with
`EarnedPatterns` from `features/progression` what the user has earned. Users also
see their own page while it is private. `ReportDialog` tells the administrators
about a profile. The rules for all this stand at `/rules`.

**Settings.** `SettingsPage` shows the form of `src/features/settings`
beside `SolvePreview`, which says what the settings mean for the next solve
before they are saved. `useTimerPreferences` keeps what the user has changed;
saving sends only that, and "Try it" saves it before it opens the timer. The
rest of the app follows the settings, which are described in
[API_DESIGN.md](../docs/04-architecture/API_DESIGN.md), section 5.2, through two
hooks. `useTimerSettings` returns the saved settings, or the defaults for
visitors and for as long as the saved ones are loading or cannot be loaded.
`useTimeDecimals` returns how many decimals to show; pass it to `formatTime`
wherever a time is shown.

**Theme.** The form also has the theme. `SettingsPage` shows one as soon as it is
chosen, with `tryTheme`, and goes back to the saved one when the user leaves without
saving. `useUserTheme` takes over the saved one after signing in; visitors have that
of their device.

**Language.** Once there are several, the form and the foot of the start page offer
them. `useUserLanguage` shows the page in the language of the user after signing in, or
saves the one that is shown if they have never chosen any.

**Email verification.** New accounts must verify their email before they can
sign in. After registering, `/check-email` shows the address and lets the
user resend the link once a minute. The emailed link opens
`/verify-email?token=…`, which verifies the account and then drops the
single-use token from the address. A rejected link offers a new one, a failed
request can be retried, and `/resend-verification` requests a link without
registering again; the sign-in screen links to it after a rejected attempt.
With the backend's `EMAIL_PROVIDER=console` the emails are printed in the API
logs. The API answers alike for every address, so no screen says whether an
account exists or is verified.

**Password recovery.** Recover access on the sign-in screen opens
`/forgot-password`, which requests an email with a link to
`/reset-password?token=…`. The link works once and for a limited time
(`PASSWORD_RESET_TOKEN_MINUTES`), and a new password signs the account out on
every device. A rejected link leads back to `/forgot-password`. The email is
sent by the Celery worker, so with `EMAIL_PROVIDER=console` it is printed in
the worker's logs.

See [Authentication and Security](../docs/04-architecture/AUTHENTICATION_AND_SECURITY.md)
for the backend side.

## Start page

`src/features/start` is what a visitor sees at `/`. It is complete without the
server: nothing on it is loaded, so nothing on it can fail or move.

- **Lessons:** the nine cubes come from `BEGINNER_LESSONS` in the learning feature.
  "Start lesson 1" uses the id from `backend/content/courses`, and a visitor signs
  in or creates an account first.
- **Every move has a letter:** six buttons for each kind of move turn a
  `TurningCube`. It waits in the middle of its
  first move; the next press goes on from there.
- **Sample account:** `lib/sampleAccount.ts` has its times in seconds and the days
  before today, so the chart always ends today. `SolveTimesChart` draws it, the same
  one as in the statistics.
- **Algorithms:** all 78 cases of the algorithms feature. On a phone they are plain
  pictures.
- **Today's scramble** is `dailyScramble()`, the same for everyone on a day: that of a
  famous solve from `FAMOUS_SOLVES`. The sign-in page and the overview show it too,
  and the timer names the solver after the solve. "Time it
  now" hands it to the timer as router state.

## Starting point

`src/features/welcome` asks a new user one question at `/welcome`: how fast they
solve a cube. The answer is saved as `starting_point` in the settings and only picks
what comes first. `lib/startingPoints.ts` is the one list of the answers and of the
step that each one opens.

- **Who is asked:** the overview leads to the question if it was never answered or
  skipped and there is no solve and no started lesson. `useAsked` remembers who has
  seen it, so nobody is sent there twice before the app is loaded again.
- **After it:** `/welcome/:answer` shows the first step beside the timer. "12 seconds
  or less" opens the timer at once, and "Skip" the overview.
- **On the overview:** the same step stands in the place of the next lesson until the
  user starts a lesson.

## Overview

`src/features/overview` is the home page at `/` of a signed-in user. It shows the
next lesson with its cube, the last solves, the best results, the solves of today,
the days in a row with a lesson, and what to practise from the lessons so far. It
has no data of its own: it uses the queries of the learning and solving features,
so a new solve or a completed lesson shows here as well.

- **Next lesson:** from the course used last, or the first in the catalog that is
  not completed (`courseToContinue`).
- **Last solves:** at most twelve, all from the session used last, because the
  average in the chart never mixes sessions (`latestSolvesQuery`). The best results
  beside them are of all sessions with the same cube, which the titles name unless
  it is the 3×3×3.
- **Goals:** `distanceTo` in the solving feature compares each goal with the best
  results and the solves of today, which the page loads anyway. The timer uses it as
  well, to say when a solve reaches a goal.
- **Today's scramble** is that of a famous solve, as on the
  [start page](#start-page), with the way to the timer.
- **Practice:** `lib/exercises.ts` has exercises for the lessons that are worth
  repeating. One appears once its lesson is started, and leads to a
  [drill](#practice), to the timer or to the lesson.
- **Today and streak** follow the time zone of the browser. `localDay` gives the
  limits of the day for `GET /solves`, and `GET /learning/streak` gets the name of
  the zone. Both are loaded again at midnight while the page is open.
- **Failures:** a part that cannot be loaded says so, and the rest of the page
  stays. Only if nothing can be loaded, the page is replaced by an error.

## Courses

`src/features/learning` shows the published courses from the API with TanStack
Query:

| Route                                  | Page                                 | Visitors                         |
| -------------------------------------- | ------------------------------------ | -------------------------------- |
| `/courses`                             | The courses, Learn in the navigation | Yes, with Sign in to start       |
| `/courses/:courseId`                   | A course and its lessons             | Yes, with the lessons locked     |
| `/courses/:courseId/lessons/:lessonId` | A lesson                             | Sent to sign in, then back to it |
| `…/lessons/:lessonId/video`            | A lesson to watch                    | Sent to sign in, then back to it |
| `…/lessons/:lessonId/complete`         | Confirms a completed lesson          | Sent to sign in, then back to it |

Only the interface asks for an account; the API serves published lessons to
everyone. The exception is a course with `needs_premium` while [Premium](#premium) is on.
Its pages show the lessons, `LessonDialog` says that they are in Premium, and
`courseToContinue` passes over it for those who do not have it.

**Progress.** Lessons are completed one by one. The API decides which lessons
are locked; `lessonState` in `lib/course.ts` turns its answer into what a page
shows. A locked lesson is not a link, and the page at its address says which
lesson to complete first. Opening a lesson for the first time records it as in
progress. After every save `useSaveProgress` loads the course progress again,
because only the API knows what that unlocked. Opening the address of the
completion page completes nothing.

**Moves.** `LessonPlayer` shows the moves of a lesson on a cube. The cube, its
text and the buttons fit into the window together: `--cube` in
`LessonPage.module.css` makes the cube as large as there is room for, and
lessons without moves use the same size. Only high windows show a picture with
each move. If a lesson has several sequences, each is a case of its own: the text
shows its picture (`LessonCase`), and the cube shows the one that the reader
chooses there. `lib/lessonGuides.ts` says which cube the moves begin with or lead
to, so a picture always fits its moves.

**Video.** A lesson with moves can be watched. There is no video file: the API cuts
the text of the lesson into captions and moves, `videoFrom` in `lib/video.ts` gives
each of them its time and its cube, and `VideoPlayer` shows the moment that
`usePlayback` has reached. The cube and the bar change with every frame, so they are
set directly and not through React. `LessonLoader` and `LessonEnd` are shared with
the page for reading. The [Premium page](#premium) plays a sample.

**Content.** `LessonBlocks` renders each block type of the lesson content
described in [API_DESIGN.md](../docs/04-architecture/API_DESIGN.md) and leaves
out types it does not know. Images are static files in
`public/lessons/<course>/`. The courses come from the backend's database, so
load them first with the [import command](../backend/content/README.md).

Queries are not retried after a 4xx answer (`src/app/queryClient.ts`), so a
missing course says so at once.

## Algorithms

`src/features/algorithms` shows the cases of PLL at `/algorithms`, and those of OLL
and F2L at `/algorithms/oll` and `/algorithms/f2l`. They are open to everyone. Only the user's own times come from
the server.

- **Cases:** `lib/algorithms.ts` has the name, the group and the moves of all 119.
  Everything else is worked out from the moves on a simulated cube: the pictures,
  the arrows and the texts on how to hold, spot and set up a case. So change only
  the moves. A `|` between two moves begins a new part to learn. The order in this
  file is the order on the page.
- **Search:** `findAlgorithms` looks in all lists by name ("T", "T perm", "Sune",
  "27", "Fish") or by some of the moves ("R U R'"). The best kind of match decides.
  The search stands in the address as `?q=`, so it is there again on the way back.
- **OLL and F2L:** on a large screen the chosen case lies beside the pictures, and stands in
  the address as `?case=oll-27`.
- **F2L:** every case has its slot at the front right. The pieces on top are grey, except
  for the pair. Sites do not agree on the numbers of these cases.
- **One case:** `/algorithms/pll-t` shows a case from all sides, with its moves and
  a cube that does them (`createMovePlayer`, shared with the lessons). It keeps the
  `?q=` of the list for the way back.
- **Other algorithms:** `lib/otherWays.ts` has further algorithms for most cases, each
  written so that it solves the case as it is held. A test proves this for all of
  them. `useOwnAlgorithms().of(case)` gives a case with the moves that the user has
  chosen, and every place that shows moves uses it. A visitor's choice stays in
  memory.
- **On paper:** `PrintSheet` takes the place of the whole app while the browser prints
  a list, and is drawn only for that time (`usePrinting`). It has the cases that the
  list shows.
- **Times:** a signed-in user sees the best time of each case of PLL in the list, and
  the last twelve attempts on the page of a case. The keys of both queries begin with
  `['algorithms', 'attempts']`, so whatever saves an attempt refreshes them together.

## Timer

`src/features/solving` holds the timer at `/timer`, which is open to everyone,
and what other features need to show solves. The history of the solves belongs
to the [statistics](#statistics).

**Timing.** `useHoldTimer` starts the timer when the spacebar or the touch
screen is held for 0.3 seconds and released, and stops it on any key, a touch
or a click. The user's settings can change both. Each attempt keeps the
settings it began with, so a change never affects a solve that is running. The
hook measures with the times of the input events, in whole milliseconds.
`formatTime` cuts off the digits that are not shown and never rounds. A penalty
is kept beside the time and applied only when it is shown.

**Inspection.** When it is on, a first press or tap starts the inspection on
release, and holding then starts the solve. Escape or Cancel inspection ends it
without a solve. `lib/inspection.ts` has its rules: the seconds left, and the
+2 or DNF for starting too late. `useInspectionAlerts` beeps once after 8
seconds and twice after 12, and shows it as text.

**Focus.** From the moment the timer is held until the solve ends, the clock
fills the screen and is all there is to see: red while it is held, green when
letting go starts the solve. The inspection fills it too, with a hint and its
cancel button under the clock. What stands around the clock has rows of its own,
so the digits stay in one place from the countdown to the end of the solve.
Each digit has a cell of the same width, also in a result.

Between the page and the full screen, `Glide` moves the time with a transform in
200 ms. The state and the measured time never wait for it, and the next press
turns it round where it is. The colours that tell what to do change at once.

**Saving.** `model/unsavedSolves.ts` puts a finished solve into `localStorage`
before it is sent, and removes it once the API has confirmed it. Solves that
could not be saved are sent again on request, with the next solve and on the
next visit. Each solve has its own ID, so sending it twice stores it once. With
auto-save off, a solve is kept nowhere until the user presses Save solve, and
the next solve replaces it.

**Sessions.** Solves go into the chosen session, by default the newest one. The
name of the session on the sheet opens a popover to choose another; a list of
all sessions has what is needed to create, rename and delete them. The choice is
remembered in the browser. The sheet shows the averages of the session and its
latest solves, newest first.

**Cubes.** Each session is for one cube, the `Puzzle` of `@/shared/lib/puzzles`,
which is chosen with its creation. The timer takes the scrambles and the net from
it. Times of different cubes are never compared, so requests and queries for
statistics take a `SolveSource`: the id of a session, or a cube for all sessions
with it (`lib/solveSource.ts`). The name of a cube is shown everywhere but for the
3×3×3, which most users never leave.

**Averages.** `lib/averages.ts` follows the same rules as the API, which are in
[BUSINESS_RULES.md](../docs/02-requirements/BUSINESS_RULES.md), section 6.1;
change both together. The timer calculates in the browser so that solves that
are not saved yet, and those of visitors, count at once.
`useSessionStatistics` uses the newest 100 solves, which every current average
fits in. In a longer session `/statistics/times` and `/statistics/overview` add
the best averages and the mean. A best average that an unsaved solve may have
changed stays empty there until the solve is saved. So do the mean and every best while an
unsaved solve is older than the loaded ones, because it may already be stored. The PB badge marks the fastest of all the
user's solves with the same cube, not only of the session.

**Timers and cubes with Bluetooth.** While `GET /features` says that `bluetooth` is on,
"Connect" beside the scramble connects a GAN timer or a smart cube, in browsers that can
do it ([ADR-0019](../docs/04-architecture/decisions/ADR-0019-bluetooth-in-the-browser.md)).
`lib/bluetooth.ts` is the only file that knows the library. `model/connectedDevice.ts`
holds the connection, which lasts until the page is loaded again, and passes its signals
on to `useDevice`, which starts and stops the clock of `useHoldTimer`. For a cube,
`lib/scrambleProgress.ts` compares it with every position of the scramble, and
`lib/cubeSolution.ts` reads the steps and the solution from its turns. Tests replace the
library with a stand-in (`ui/DeviceTool.test.tsx`).

**Changes.** `useSolveChanges` corrects the penalty of a saved solve, which is
shown before the API answers, and deletes solves, which a message can undo until
the next solve starts (`lib/offerUndo.ts`).
Changes made in one place go through `showSavedSolve`, `showChangedSolve` or
`forgetSolve` in `api/queries.ts`, which update every loaded list and the
statistics.

**Visitors.** Their solves are kept in memory (`model/visitorSolves.ts`), so
they are gone after a reload. They are not moved into an account.

**Without a connection.** When the session cannot be restored because the server
does not answer, `SessionGate` offers `OfflineTimer` to whoever was signed in last.
`model/offlineTimer.ts` remembers who that is and the session in use, and
`features/settings/model/lastSettings.ts` their settings, until they sign out. The
solves wait among the unsaved ones, and `useSaveWaitingSolves` sends them from any
page once their user is signed in. The router does not exist at that time, so
nothing in `OfflineTimer` may use a link.

## Scrambles

`generateScramble` in `src/features/solving/lib` returns a random-state scramble
for one of the cubes as text. `useScrambles` keeps the next one ready during a
solve, and the open one of each cube while the user changes sessions. It is
generated in the browser by [cubing.js](https://js.cubing.net/cubing/) in a web
worker, and the library is loaded with the first scramble. It rejects when the
library cannot be loaded or does not answer within 30 seconds. The 4×4×4 has two
minutes, because its first scramble needs large tables. If the worker
could not start, trying again fails too until the page is reloaded.

`cubeStateFromMoves` from `@/shared/lib/cubeState` turns a scramble or an
algorithm into the state that `Cube` and `CubeNet` draw. For the scramble of a
saved solve use `scrambledCube`, which returns null when it cannot be read:
csTimer has some that are whole sentences. Show a scramble with
`CubeNet`, because only all six sides together show whether a cube is scrambled
correctly. `Cube` hides three of them and is for lessons and for pictures:

```tsx
<CubeNet state={cubeStateFromMoves(scramble)} className={styles.net} />
<Cube state={cubeStateFromMoves("R U R' U'")} />
```

It starts from a solved cube with white on top and green in front, or from the
state passed as the second argument, and reads face turns, wide turns (`r` or
`Rw`), slices (`M`) and rotations (`x`). Anything else, such as brackets,
throws an error.

The `build` options in `vite.config.ts` are needed for the worker to start in
production, and the dev server and the unit tests do not show when they stop
working. After updating Vite or `cubing`, generate a scramble in a production
build (`npm run build` and `npm run preview`).

## Practice

`src/features/practice` holds the drills. They are open to everyone, like the
timer. `lib/drills.ts` lists the ones that can be done, with their texts.

- **`/practice/:drill?`** is the list with one drill open to be started. On a
  phone its card stands in its place in the list.
- **`/practice/:drill/run`** is the drill itself, without the navigation. Answers
  can be given with the keys 1 to 4 while the focus is in the drill. Stopping leaves
  no result.
- **`/practice/:drill/result`** gets the finished drill as router state, so it also
  survives a reload.

**Name the case** asks ten questions about the 21 cases of PLL or the 57 of OLL.
`lib/questions.ts` draws them: every chosen case comes once before one comes again, each
with the top turned and other colours in front. A case of OLL also has a random case of
PLL below its yellow stickers, so that only they tell which one it is. Two of the wrong
names are from the same group as the right one. The time runs from the picture to the
answer, and the next question waits until the user goes on. The chosen set and the
groups of both sets stay in this browser (`model/chosenGroups.ts`). The result compares
the cases that were mixed up, and its button starts the drill with only those that were
missed, given as router state. How to recognise a case is said by `recognitionOf` of the
algorithms. It describes the picture of the case, so the two always stand together.

**One algorithm** measures the same moves ten times with `useHoldTimer`. The case is
in the address, `?case=pll-t`, for the list as well as for the drill, and any case of
the algorithms can be given there: "Practise T" on the page of a case does so. Without
one it is the case of the last time. A time can be left out if a move went wrong. The
times are not solves either. When the drill is finished, each of them is saved as an
attempt at the case (`saveAttempts` of the algorithms), and their average as the result.

**White cross** has three scrambles without a clock, and the user says how each one
went. **Slow solve** uses `useHoldTimer` of the timer, but shows the time only at the
end. It is not a solve: it does not appear in the history or the statistics.

**Results.** `ResultFrame` is the same for every drill, and `CasesResult`,
`TimesResult` or `ScramblesResult` fills it. It saves the result of a signed-in user when it opens. The
id is chosen when the drill ends, so sending it again after a reload does not store it
twice. If it cannot be saved, the page says so and offers to try again. Visitors keep
the last result of each drill until they reload or sign in.

## Profile

`src/features/progression` shows what the user has earned, at `/profile`. The
account menu leads there and says how many stars and coins the user has.

- **`/profile`** lists the achievements. Each teaches the cube a pattern, which is
  drawn from its moves. The grey cubes below are the next ones, one of each kind
  (`nextOf` in `lib/achievements.ts`).
- **`/profile/stars`** shows the level as an unfolded cube that the stars fill up,
  sticker by sticker, and where the stars are from.
- **`/profile/coins`** lists every coin earned and spent. It belongs to
  `features/shop`.

The API decides what is earned, how many stars it brings and where the levels
start. Names, texts and patterns are content of `lib/achievements.ts`, and the
colours of the levels of `lib/levels.ts`. The achievements are loaded again
wherever they are shown, because every solve, lesson and drill can change them.

## Shop

`src/features/shop` sells looks for coins. Names and texts of the items are content
of `lib/items.ts`; prices, and what the user has, come from the API.

- **`/shop`** shows the chosen item, `?item=MAT_BRICK`, on the page itself: with
  the best time of the user, the cube, and for a mat the whole dark ground.
- **`/shop/yours`** has what the user owns, and puts it to use.
- **`/timer?try=MAT_BRICK`** is the timer with an item that is not bought yet.

**Looks.** `src/shared/lib/look.ts` holds the look in use and the one that is
tried on, and writes both to the root element as `data-digits`, `data-mat` and
`data-stickers`. `looks.css` gives each value its colours, font and widths as
custom properties. So no component knows the look: write `var(--mat-ground)`,
`STICKER_COLORS` or `var(--digits-font)`, and it follows. A preview sets the same
attribute on its own element. The browser remembers the look, so that a page does
not open in another colour, and visitors have the first one.

**Digits.** The sticker and the segment digits are two small fonts, because the
timer writes its time as text on every frame. `scripts/make-digit-fonts.py` draws
them. Other characters come from Rubik.

To add an item, add it to the API, to `ItemId` and `lib/items.ts`, and to
`looks.css`.

## Community

`src/features/community` is where users meet. Visitors can read all of it but the
friends.

- **`/community`** ranks everyone with a public profile. `LeaderboardPage` asks for
  the user's own place first, because that brings their latest solves to the
  leaderboard. `PersonName` is a user in a list, with the way to their profile.
- **`/community/competition`** shows the results of the weekly competition.
  `CompetitionTimer` is `TimerScreen` of the solving feature with the cubes of the
  week: the API sends the state of a cube, and `useScrambleTo` finds the moves.
- **`/community/challenges`** shows the three challenges of the week and how far the
  user has come. Their texts are in `lib/challenges.ts`; the API chooses and counts
  them.
- **`/community/friends`** ranks the user among their friends with `rankFriends`, and
  has the open requests and the invitation link. `FriendshipStatus` is the part of a
  profile that asks, accepts or ends. `useFriendChange` loads everything again that
  depends on a friendship, also the profiles.
- **`/community/chat`** has two rooms. `messagesQuery` asks for new messages every five
  seconds, and `groupMessages` puts what someone writes in a row below one name. The
  tab appears only if the server has the chat switched on, which `useFeature` in
  `src/services/features.ts` knows.
- **`ReportDialog`** reports a profile or a message.
- **`/friends?code=…`** is where that link leads. The code stands after the question
  mark, because Nginx leaves that out of its log.

## News

`src/features/news` shows what administrators write about speedcubing, to everyone.

- **`/community/news`** lists the articles, ten on a page. The community pages have
  the tab only once there is an article.
- **`/community/news/:slug`** shows one. Its text is plain, and `paragraphsOf` splits
  it at empty lines. The admin panel shows the same `ArticleView` as a preview.

## Premium

`src/features/premium` compares the plans at `/premium` and leads to the payment from
`/premium/checkout`. People pay on a page of Stripe, so no card number comes near this
code. `usePaymentPage` asks the API for the address of such a page and opens it.

- **While it is switched off**, everything is free. `RequireFeature` shows the page for
  a wrong address then, and the account menu and the account page do not mention it.
- **`useIsLocked`** says whether this user would need Premium. It only decides what a
  page offers, because the API checks it again. The challenges say it for themselves
  with `is_locked`.
- **After a payment**, Stripe leads back to `/premium/checkout?paid=1`. `AfterPayment`
  asks for the subscription every two seconds until it is there.

To add something to Premium, protect its route in the API, ask `useIsLocked` where it is
shown, and add it to the two tables in `PremiumPage`.

## Admin panel

`src/features/admin` is for administrators. `RequireAdmin` shows everyone else the
page for a wrong address, and the API checks every request itself. The routes load
the feature on their own, so nobody else downloads it.

- **`/admin`** lists all courses, and `/admin/courses/:courseId` changes one: its
  details, its sections and the order of its lessons.
- **A lesson** is written as a draft of `lib/lessonDraft.ts`, which checks the same
  rules as the backend. The preview is `LessonReading` of the learning feature, the
  same component that readers see.
- **`/admin/news`** lists the articles, and a page of its own writes, previews and
  publishes one. `useUnsavedChanges` and `LeaveQuestion` keep unsaved text from being
  lost, here and in lessons.
- **`/admin/visits`** shows the visitors of each day, the pages and the sites that
  led here. The panel itself is not counted.
- **`/admin/reports`** shows what users have reported about profiles, and hides a
  profile or shows it again.
- **Changes** go through `useContentChange`. It puts the answer into the cache and
  loads the public courses again. The API answers 409 when a change does not fit any
  more; then the page shows the present state.

## Statistics

`src/features/statistics` holds three pages, which need an account.
`StatisticsLayout` gives the first two their tabs and the choice of a session, or
of all sessions with one cube. The choice stays in the address, `?session=<id>` or
`?cube=4x4x4`, on every page.

**Performance** at `/statistics` says how the average of 12 has changed since
the first one, and shows every solve, the best times and how the times are
spread. `lib/progress.ts` words the title. Until there is an average of 12, the
page counts the solves that are missing for the next average instead.

The chart is an SVG without a library. Solves stand at equal distances, because
days without any would press the others together. Every average has a line in its
own colour, `--average-ao12` and so on in `tokens.css`, and the mean of all solves
is dashed. Yellow and red are not among them, because they mean a record and a DNF.
All lines show at first; the ticks beside the chart hide them, and the browser
remembers that (`model/hiddenLines.ts`). Hidden lines still count for the scale, so
nothing moves. The times beside the ticks are those under the pointer, or else the
latest. A DNF is a cross above the highest line, and leaves a gap in the averages
that become a DNF. With more
than 100 solves each sticker is the mean of several in a row. A few very slow
times, such as that of a timer that nobody stopped, do not decide the scale
(`usualTimes`); an arrow above the highest line stands for them.

**History** at `/statistics/history` lists the solves by day, 50 at a time. The
last day waits for its other solves before it is shown (`lib/days.ts`). The
solve at `/statistics/history/:solveId` is open beside the list, by default the
newest one, where its penalty can be corrected and the solve deleted. On a phone
it has a page of its own. The old addresses under `/timer/history` lead here.

With a solve in the address, the list begins around it: `newerSolvesQuery` asks
how many newer ones there are, and `historyQuery` starts 25 before it and loads
in both directions. Its row is brought to the middle of the window once. When
newer solves appear above, the rows stay where they are on the screen.
`SolveLink` leads there from every other list of solves.

**The solves of a best average** are at `/statistics/ao5` and so on. A best
average always comes from one session.

Query keys start with `statistics`, so that the functions in
`features/solving/api/queries.ts` reach them after every change. The feature
imports from solving, never the other way round.

## Sharing a result

`ShareButton` in `src/features/sharing` makes a picture of a result and shows it in a
dialog. Give it a `SharedResult` with texts that are ready to be read. `drawResult`
draws it on a canvas with 1080 × 1080 pixels and takes the mat, the stickers and the
digits from the styles of that canvas, so the picture has the look of the user.

Nothing is sent to the server. The user hands the file to another app where the
browser can do that, and saves or copies it elsewhere. Do not put the scrambles of a
competition into a picture, because others may not have solved them yet.

## Installed app

`public/manifest.json` describes the app that a browser installs. Browsers offer that
at a moment of their own; `followInstallOffer` keeps the offer back until the user
chooses "Install the app" in the account menu (`InstallItem`). iPhones make no offer,
so the entry explains there what to do.

`service-worker/index.ts` keeps the files of the app in the browser. Pages always come
from the server first, and answers of the API are never stored
([ADR-0017](../docs/04-architecture/decisions/ADR-0017-own-service-worker.md)). The
plugin `vite/serviceWorker.ts` puts it at `/sw.js` and tells it the names of all files.
Some parts of cubing.js are stored from the beginning, so that there is a scramble
without a connection. When an update names them differently, the build fails: look into
`dist/assets` for the new names and change `SCRAMBLER`.

There is no service worker in `npm run dev`. Try it with `npm run build` and
`npm run preview`, and remove it afterwards in the developer tools of the browser,
under Application. Safe areas of phones without a border are kept free by
`--page-margin` and `--below-page`.

## Project structure

```text
src/
├── app/         # App root, providers, routes and app-level pages
├── features/    # Feature modules (admin, algorithms, community, identity, learning, overview, practice, premium, profile, progression, settings, sharing, shop, solving, start, statistics, welcome)
├── services/    # API client (tokens, refresh, CSRF) and other integrations
├── shared/
│   ├── config/  # Environment configuration
│   ├── i18n/    # Languages of the interface
│   ├── lib/     # Small utilities
│   ├── styles/  # Design tokens and global styles
│   └── ui/      # Shared UI components
└── test/        # Test setup
e2e/             # Browser tests
service-worker/  # Keeps the app in the browser
vite/            # Plugins of the build
```

`src/main.ts` loads the texts of the language first and then the app, which starts in
`src/app/start.tsx`. The plugin `vite/preloadStart.ts` tells the browser about the
second file in advance, so that this costs no time.

Import from `src/` with the `@/` alias, for example
`import { env } from '@/shared/config/env'`.

## Languages

The website is in English and ready for other languages. The texts stay where they are
shown, and [Lingui](https://lingui.dev) finds them by their macros
([ADR-0020](../docs/04-architecture/decisions/ADR-0020-translated-interface.md)):

```tsx
import { plural, t } from '@lingui/core/macro';
import { Trans } from '@lingui/react/macro';

<h1><Trans>Your sessions</Trans></h1>
<button aria-label={t`Delete ${name}`} />
plural(count, { one: '# solve', other: '# solves' });
```

- Every text that a user can see or hear needs one of them. Only the admin panel, the
  design system page, `publicPages.ts` and the content (lessons, algorithms and news)
  stay in English. Content has `lang="en"`.
- Write whole sentences. Do not put them together from pieces, and do not choose
  between `solve` and `solves` yourself.
- `src/shared/i18n` has what belongs to the language: `LOCALE` for `Intl`,
  `formatNumber`, `joinNames` for "a, b and c", and `withinSentence` for a name that
  begins with a capital letter alone. `countOf` in `src/shared/lib` counts solves,
  lessons and the like.
- The language is known before any other file is loaded, so `t` also works at the top of
  a file. It never changes while the page is open: `changeLanguage` loads it again.

To add a language, for example German:

1. Add `'de'` to `locales` in `lingui.config.ts`, and run `npm run texts`. This writes
   all texts to `src/locales/de.po`. Until then, Lingui says that no locales are
   defined, which is right.
2. Translate the file, with [Poedit](https://poedit.net) or any other editor for it.
   Somebody who solves cubes should read it, and a lawyer the privacy page and the rules.
3. Add the language to `LANGUAGES` in `src/shared/i18n/languages.ts`, with
   `loadTexts: () => import('@/locales/de.po')`. From then on the build fails if a text
   is missing, and users can choose it on the start page and in the settings.
4. Add it to `Language` in `backend/src/shared/language.py`. mypy then names the two
   places that need the texts of its emails.
5. Say on the privacy page that the browser remembers the language.

After a text was changed, run `npm run texts` again and translate what is new. CI fails
if this was forgotten. The font has Latin, Cyrillic, Hebrew and Arabic letters, and the
browser loads those that a page needs. Languages that are written from right to left
need work on the layout first.

## Design system

The UI follows the Figma design system in [`design/`](design/README.md),
summarised in [Design-System.md](../docs/03-design/Design-System.md). Run the
dev server and open <http://localhost:3000/design-system> to see every
shared component and state; the page exists in development only.

**Tokens.** `src/shared/styles/tokens.css` defines the colours, radii, text
styles, page measures and motion as CSS custom properties. Every part of a page
stands on one of two grounds, set with `data-ground`: the dark `mat` for the
cube, the clock and actions, and the white `sheet` for reading and forms. The
ground sets the role tokens, such as `--ink`, `--text-quiet`, `--line` and
`--link`, so a component looks right on both. Style components with CSS Modules
and these tokens, not with raw colours. Set text with a text style and its
tracking, for example `font: var(--type-page-title)` and
`letter-spacing: var(--tracking-page-title)`.

**Dark theme.** Only the sheet has one, because the mat is always dark. The end of
`tokens.css` holds its colours. `src/shared/lib/theme.ts` decides between the two and
writes `data-theme` to the root element before anything is drawn. A component that
takes its colours from the role tokens needs nothing else. Use `--accent` for a mark
that is blue, such as a bar or a sticker, and `--accent-text` for blue words and
icons; `--action-ground` is only for fills with white text on them. What is white or
yellow in both themes, such as a tag, has `--ink-on-light` for its text. Paper stays
light, because the colours stand in `@media screen`.

**Widths.** The design is drawn at 1440 and at 390 px. The layout for phones
applies up to 959 px, where the mat stands above the sheet. The content is at
most 1280 px wide; `--page-margin` and `--page-gutter` keep it in line with the
navigation.

**Font.** Rubik is self-hosted from `@fontsource-variable`. Until it has loaded,
`fonts.css` stretches Arial to its measures, so that no line breaks differently
afterwards.

**Motion.** Only `transform`, `opacity` and `clip-path` move, with the durations
and curves of `tokens.css`. `usePresence` keeps an element on the page until it
has moved out, and turns it around when it is opened again on its way. What is
used all the time, such as the navigation, does not move, and the clock only
glides to its other place. With Reduced Motion, every change applies at once.

**Icons.** The design's icons are Lucide, so use
[`lucide-react`](https://lucide.dev/icons/) (24 px, 2 px stroke by default)
instead of copying SVGs from the export. Mark decorative icons
`aria-hidden`.

**Logo and app icons.** `Logo` draws the sign and the name as an SVG. `public/`
holds the favicon, the home-screen icons and `manifest.json`, which are served
from the site root. All of them show the sign of `Logo` on a dark tile. When the
sign changes, change `public/icon.svg` first, then draw the others from it:
`favicon.ico` with 16, 32 and 48 px, and the PNG icons, on which the sign takes
64 % of the height. `icon-maskable-512.png` and `apple-touch-icon.png` fill their
square, because the system rounds the corners. The first drawing of the sign is kept
in `src/shared/assets/cubiland-logo-original.png`, which the app does not import.

**Page titles.** `usePageTitle()` names a page in the browser tab. Each page calls
it once, with a name that also fits while the page is loading.

**Components.** Import from `@/shared/ui`:

| Component                                       | Use                                                                                                                                                                                     |
| ----------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Button`, `ButtonLink`                          | Actions and links styled as buttons: `primary` for the main one, `secondary`, `outline` for a third one on the mat, `destructive`; `loading` keeps the focus and ignores clicks         |
| `IconButton`                                    | Button with only an icon; `label` is required                                                                                                                                           |
| `TextLink`, `LinkButton`                        | A link in the colour of its ground, and an action that looks like one                                                                                                                   |
| `TextField`, `PasswordField`, `TextArea`        | Labeled fields with a `hint` or an `error` below them; `TextArea` can show a `count`                                                                                                    |
| `Switch`, `Choice`                              | On or off, and a choice between two to four short values. The visible name stands beside them                                                                                           |
| `Filter`, `Tabs`                                | A button that narrows a page down to one part, and links between the pages of one area                                                                                                  |
| `Dialog`                                        | Modal on the native `<dialog>`, controlled by `open` and `onClose`; with `sheet` it rises from the foot of a phone. Name a close button with `closeLabel` when no action only closes it |
| `toast`, `Toaster`                              | `toast.success()`, `toast.error()`, `toast.info()`, with an `action` such as Undo; `Toaster` is mounted in `App`                                                                        |
| `useFailureMessage`                             | A message for as long as something has failed, with another try                                                                                                                         |
| `StatusMessage`                                 | The result of a form or a dialog, beside it                                                                                                                                             |
| `MatPage`                                       | A page that says what has happened and where to go on, such as a failed load or a wrong address                                                                                         |
| `Skeleton`                                      | A gray shape where content is loading; say what is loading in a text for screen readers                                                                                                 |
| `Cube`, `TurningCube`, `CubeNet`, `StickerFace` | A 3×3×3 cube in any state, one that turns its layers, all six sides unfolded for a scramble, and one face from the front                                                                |
| `Avatar`, `RecordTag`, `Logo`                   | The user's own picture or the one made from the name, the mark of a personal best, and the logo                                                                                         |
| `TopBarEnd`                                     | Puts something at the end of the top bar of a phone                                                                                                                                     |

Toasts render behind an open modal dialog, which sits in the browser's top
layer. Report the outcome of an action started in a dialog with the
dialog's `status` prop instead.

## Accessibility

Every page has to meet WCAG 2.2 AA. `e2e/accessibility.spec.ts` runs
[axe](https://github.com/dequelabs/axe-core) on the main pages in both themes. It
finds missing names, low contrast and content outside of landmarks, but not whether
a page makes sense without seeing it. For a new page, also check these by hand:

- **Keyboard:** Tab reaches everything, in the order of the page, and the ring is
  seen. What is dragged can also be moved with buttons (`CropDialog`). Single keys
  other than the spacebar work only while the focus is in the part they belong to.
- **Names:** an `aria-label` begins with the text that is seen, so that people who
  speak to their computer can say it.
- **A new page:** `usePageTitle` names it, and `PageAnnouncer` says that name to
  screen readers. If the focus was on something that is gone, it goes to the page.
- **Small screens and large text:** nothing is cut or needs scrolling to the side at
  a width of 320 px, or with the
  [text spacing](https://www.w3.org/WAI/WCAG22/Understanding/text-spacing.html) of
  WCAG.
- **Contrast themes:** Chromium shows them under "Emulate CSS media feature
  forced-colors". The system then sets all colours and removes shadows. A mark that
  is only a colour needs `forced-color-adjust: none`, and a control without a border
  gets one in `@media (forced-colors: active)`. `global.css` colours what is pressed
  or current.

## Docker image

```bash
docker build --tag cubiland-frontend .
docker run --rm -p 8080:8080 cubiland-frontend
```

The image builds the bundle on Node 24 and serves it from an unprivileged
Nginx on port 8080 (see `nginx/`). Paths without an HTML file of their own fall
back to `index.html` for client-side routing, hashed files under `/assets/` are
cached for a year, and HTML files are never cached. Access logs record
only the request path, never the query string or referrer, so tokens in
emailed `/verify-email` and `/reset-password` links stay out of them. The
image serves static files only. Production uses the same image with the
configuration in `../nginx/`, which adds HTTPS and `/api`; see
[DEPLOYMENT.md](../docs/06-deployment/DEPLOYMENT.md).

Pass `--build-arg VITE_API_BASE_URL=...` to build against an API on another
origin, and add that origin to `connect-src` in `nginx/app.conf`. Such a build can
sign in, but it cannot read the CSRF cookie the API sets on its own host, so it
cannot restore a session after a reload or revoke it on sign-out; use it for local
experiments only.

## Design

The Figma export the UI is implemented from lives in [`design/`](design/README.md).
