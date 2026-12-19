# Cubiland Frontend

React single-page app for Cubiland, built with Vite and TypeScript.

## Stack

- **React 19** with **TypeScript 6.0** (strict), bundled by **Vite 8**
- **React Router** for client-side routing
- **TanStack Query** for server state, **Zustand** for shared client state
- **Vitest** with **React Testing Library** and jsdom for tests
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

CI (`.github/workflows/frontend-ci.yml`) runs lint, the format check,
type-check, tests, the build and the Docker image build.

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
| `DEV_SERVER_POLLING` | unset                   | Set to `true` to detect file changes by polling, for bind mounts that do not forward file events.     |

The proxy target uses `127.0.0.1` rather than `localhost` because Node may
resolve `localhost` to `::1`, while Docker Compose publishes the API on IPv4
only.

## Project structure

```text
src/
├── app/         # App root, providers, routes and app-level pages
├── features/    # Feature modules (identity, learning, solving, admin)
├── services/    # API client and other integrations
├── shared/      # Code shared across features (config, UI, utilities)
└── test/        # Test setup
```

Import from `src/` with the `@/` alias, for example
`import { env } from '@/shared/config/env'`.

## Docker image

```bash
docker build --tag cubiland-frontend .
docker run --rm -p 8080:8080 cubiland-frontend
```

The image builds the bundle on Node 24 and serves it from an unprivileged
Nginx on port 8080 (see `nginx.conf`). Unknown paths fall back to
`index.html` for client-side routing, hashed files under `/assets/` are
cached for a year, and `index.html` is never cached. Access logs record
only the request path, never the query string or referrer, so tokens in
emailed `/verify-email` and `/reset-password` links stay out of them. The
image serves static files only; `/api` must be routed to the backend by the
reverse proxy in front of it. Pass `--build-arg VITE_API_BASE_URL=...` to build against an API
on another origin.

## Design

The Figma export the UI is implemented from lives in [`design/`](design/README.md).
