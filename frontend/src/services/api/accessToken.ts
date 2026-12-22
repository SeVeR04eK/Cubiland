// The access token lives only in this module's memory, never in
// localStorage, sessionStorage or a cookie, so injected script cannot read it
// from storage and it disappears when the tab closes. A reload gets a new one
// from the refresh cookie instead.
let accessToken: string | null = null;
let sessionEpoch = 0;

export function getAccessToken(): string | null {
  return accessToken;
}

export function setAccessToken(token: string): void {
  accessToken = token;
}

export function clearAccessToken(): void {
  accessToken = null;
  sessionEpoch += 1;
}

/**
 * Changes whenever a session ends in this tab, so that a request can tell
 * whether the current token still belongs to the session it started under.
 */
export function getSessionEpoch(): number {
  return sessionEpoch;
}
