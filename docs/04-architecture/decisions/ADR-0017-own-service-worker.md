# ADR-0017: A Small Service Worker of Its Own

- **Status:** Accepted
- **Date:** 2026-12-27
- **Scope:** Installing Cubiland as an app, and opening it without a connection

## Context

Users want Cubiland beside the other apps of their phone, and the timer also where there is no connection, as in many halls where competitions take place. A page without a connection needs a service worker, which decides what the browser loads from the network and what from its own store. A wrong rule there is hard to repair, because a browser can go on showing an old version.

## Decision

The build makes a **service worker of about seventy lines**, `frontend/service-worker/index.ts`, with three rules:

- **Pages come from the server first.** Only without an answer does the stored `index.html` take their place. A new version is therefore always shown at the next visit, as without a service worker.
- **Files in `/assets/` come from the store first.** Their names change with their content, so a stored one is never old. Files that the present version does not have are deleted.
- **Everything else is not touched**, above all the API. What a user has stored at Cubiland never stays in the browser because of it.

The first visit stores the app and what finds a scramble for the 3×3×3, about 400 KB when compressed. The other files are stored when a page loads them.

Without a connection, whoever was signed in in this browser can use the timer. Their solves wait in the browser, as they already do when a request fails, and are sent once their user is signed in again.

## Alternatives Considered

- **Workbox with `vite-plugin-pwa`:** not selected, because it brings many packages for what these three rules do. Its usual setup shows the stored version first and the new one after a reload, for which the user needs a message.
- **Storing the answers of the API as well**, so that statistics and lessons open without a connection: not selected. They would stay in the browser after signing out, and could contradict what is stored on the server.
- **An app for each store:** not selected, because it would need its own releases, reviews and accounts for the same pages.

## Consequences

**Benefits**

- The app opens without a connection, and the timer works with everything it needs.
- There is no question about a new version, and no page that is older than the server.

**Trade-offs**

- Without a connection only the timer works. The sheet shows only the solves that wait.
- Scrambles for the 2×2×2 and the 4×4×4 need files that are stored when such a session is first used.
- A new version of cubing.js can name its files differently. The build then fails and says so.
- Browsers on the iPhone do not offer to install an app. The entry in the menu explains how it is done there.

## Related Documents

- `../SYSTEM_ARCHITECTURE.md`
- `../INFRASTRUCTURE_AND_DEVOPS.md`
