// The access token lives only in this module's memory, never in
// localStorage, sessionStorage or a cookie, so injected script cannot read it
// from storage and it disappears when the tab closes. A reload gets a new one
// from the refresh cookie instead.
let accessToken: string | null = null;
let sessionEpoch = 0;
const accountChangeListeners = new Set<() => void>();

/** The id of the user a token was issued to, or null when it does not say. */
function accountOf(token: string | null): string | null {
  try {
    const payload = token?.split('.')[1] ?? '';
    const claims = JSON.parse(atob(payload.replace(/-/g, '+').replace(/_/g, '/'))) as {
      sub?: unknown;
    };
    return typeof claims.sub === 'string' ? claims.sub : null;
  } catch {
    return null;
  }
}

export function getAccessToken(): string | null {
  return accessToken;
}

/**
 * Two sign-ins at the same time can replace the token of one account with
 * that of another. That ends the session as clearAccessToken does, and tells
 * the listeners before anything is sent with the new token.
 */
export function setAccessToken(token: string): void {
  const previous = accountOf(accessToken);
  const next = accountOf(token);
  accessToken = token;
  if (previous === null || next === null || previous === next) return;
  sessionEpoch += 1;
  accountChangeListeners.forEach((listener) => listener());
}

/**
 * Registers a listener called when the token changes to one of another
 * account. Returns an unsubscribe function.
 */
export function onAccountChange(listener: () => void): () => void {
  accountChangeListeners.add(listener);
  return () => {
    accountChangeListeners.delete(listener);
  };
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
