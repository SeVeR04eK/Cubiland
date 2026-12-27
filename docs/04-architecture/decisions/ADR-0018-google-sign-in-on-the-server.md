# ADR-0018: Signing In with Google on the Server

- **Status:** Accepted
- **Date:** 2026-12-27
- **Scope:** Signing in, registering and confirming with a Google account

## Context

Users want to sign in without another password. Google can say who somebody is, in several ways: with a script on the page, with a popup window, or by leading the browser to Google and back. Cubiland has sessions of its own, with a refresh token in an `HttpOnly` cookie, and accounts with passwords that must not be opened by anyone who gets hold of their address.

## Decision

The **server** talks to Google with OpenID Connect: the authorization code flow with PKCE, `state` and `nonce`.

- The website asks the API for the address of Google's page and opens it in the same tab. Google leads back to the API, which exchanges the code, opens a session of Cubiland and leads on to the website.
- What belongs to an attempt stands in an encrypted cookie and not in a table, because most attempts end within a minute and the others would have to be deleted.
- A Google account is known by its `sub`. The address is only shown, and used to find an account that could be connected.
- No library is added. The two requests need `httpx`, and the ID token `PyJWT`, which are there already.

## Alternatives Considered

- **Google's script on the page (Google Identity Services):** not selected. Every visitor of the sign-in page would tell Google about the visit, the content security policy would have to allow foreign scripts, and the button would not follow the theme and the language of the page.
- **A popup window:** not selected, because the page is isolated from other windows (`Cross-Origin-Opener-Policy`), and phones handle popups badly.
- **A service for identities, such as Auth0 or Keycloak:** not selected. It would replace the sign-in that exists, cost money or need its own server, and get the data of all users.
- **Connecting accounts silently when the addresses are the same:** not selected. Whoever gets an address later would get the account with it.

## Consequences

**Benefits**

- Nothing of Google is loaded before the user chooses it.
- Sessions, sign-out, and the list of devices work as before.
- Another provider with OpenID Connect needs a second class next to `GoogleOpenIdConnect`.

**Trade-offs**

- The page is left and loaded again, which loses what stood only in its memory, such as the solves of a visitor. They would not be moved into an account anyway.
- Users without a password have to go to Google once more before they change their address or delete the account.
- If Google is not reachable, they need a link by email to choose a password.

## Related Documents

- `../AUTHENTICATION_AND_SECURITY.md`
- `../API_DESIGN.md`
- `../../06-deployment/DEPLOYMENT.md`
