# ADR-0015: The Chat Asks for New Messages

- **Status:** Accepted
- **Date:** 2026-12-26
- **Scope:** The rooms at `/community/chat`

## Context

Users write to each other in two rooms, and expect an answer to appear without loading the page again. The site runs on one server with two API processes and has few users at the same time. Nothing else in Cubiland needs a connection that stays open.

## Decision

The open page **asks every five seconds** for the newest 50 messages of its room, with the same request that loaded them.

- It stops while the tab is in the background, and asks at once when the user comes back.
- Someone who has loaded older messages asks less often, because every page is a request of its own.
- A deleted message is missing from the next answer, so nothing has to announce it.

## Alternatives Considered

- **WebSockets:** not selected, because they need a second way to sign in, a channel between the API processes, limits and reconnecting of their own, and rules in Nginx. All of this would serve one page.
- **Server-Sent Events:** not selected for the same reasons, although they need less. Each reader would also hold a connection to the API the whole time.
- **Asking only for messages after the last one:** not selected, because a deleted message would stay on the page, and one that was stored a moment later than a newer one would be missed.

## Consequences

**Benefits**

- The chat is made of ordinary requests, with the sign-in, the limits and the log of all others.
- A short interruption repairs itself with the next request.

**Trade-offs**

- An answer appears up to five seconds late.
- Every open chat page causes twelve requests in a minute. The API allows 100 to each address, and one server is enough for some hundred readers.
- With more readers, Server-Sent Events can take the place of the interval. The routes stay the same.

## Related Documents

- `../API_DESIGN.md`
- `../BACKEND_ARCHITECTURE.md`
- `../INFRASTRUCTURE_AND_DEVOPS.md`
