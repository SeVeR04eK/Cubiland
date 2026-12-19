import { clearAccessToken, getAccessToken, setAccessToken } from './accessToken';
import { apiErrorFromResponse } from './ApiError';
import { parseResponse, sendRequest } from './client';
import { csrfHeaders, readCsrfToken } from './csrf';

export interface TokenResponse {
  access_token: string;
  token_type: string;
  expires_in: number;
}

const REFRESH_LOCK = 'cubiland-auth-refresh';
const TOKEN_CHANNEL = 'cubiland-auth-token';
/** How long a tab waits for another tab's new token before refreshing itself. */
export const SHARED_TOKEN_WAIT_MS = 1000;

/**
 * An access token another tab obtained, with the CSRF cookie value that was
 * current when it did. The backend sets a new CSRF cookie with each new
 * session, so a matching value means the token belongs to the session the
 * shared cookies hold now.
 */
interface SharedToken {
  token: string;
  csrf: string;
}

let inFlight: Promise<string | null> | null = null;
let tokenChannel: BroadcastChannel | null = null;
/** The newest token another tab shared for the current cookies. */
let latestShared: SharedToken | null = null;
const sharedTokenWaiters = new Set<(shared: SharedToken) => void>();
const expiredListeners = new Set<() => void>();

/**
 * Runs the refresh under a Web Lock shared by every tab of the app. The
 * backend rotates the refresh token on each use and treats a second use of
 * the old one as theft, ending the whole session; two tabs refreshing at
 * once would trip that. Once one tab holds the lock, the next sends the
 * rotated cookie, which the browser shares between tabs.
 */
function withRefreshLock<T>(task: () => Promise<T>): Promise<T> {
  if (typeof navigator !== 'undefined' && navigator.locks) {
    return navigator.locks.request(REFRESH_LOCK, task);
  }
  return task();
}

function receiveSharedToken(shared: SharedToken): void {
  // A token for an older CSRF cookie belongs to a session that has since
  // been rotated or ended.
  if (shared.csrf !== readCsrfToken()) return;
  latestShared = shared;
  // Rotating the session revoked the token this tab holds, so a signed-in
  // tab moves to the new one at once. A signed-out tab only keeps it for
  // its next refresh, which then needs no request of its own.
  if (getAccessToken() !== null) setAccessToken(shared.token);
  sharedTokenWaiters.forEach((resolve) => resolve(shared));
}

function waitForSharedToken(csrf: string, timeoutMs: number): Promise<SharedToken | null> {
  if (!tokenChannel) return Promise.resolve(null);
  return new Promise((resolve) => {
    const finish = (shared: SharedToken | null) => {
      clearTimeout(timer);
      sharedTokenWaiters.delete(onToken);
      resolve(shared);
    };
    const onToken = (shared: SharedToken) => {
      if (shared.csrf === csrf) finish(shared);
    };
    const timer = setTimeout(() => finish(null), timeoutMs);
    sharedTokenWaiters.add(onToken);
  });
}

/**
 * Shares access tokens between the app's tabs over a BroadcastChannel (same
 * origin only). Every tab uses the one refresh session the shared cookies
 * hold, and the backend accepts only the access token issued with its
 * latest rotation: a tab that refreshed must hand its token to the others,
 * or each refresh would sign the other tabs' requests out. Returns a
 * cleanup function.
 */
export function startTokenSharing(): () => void {
  if (typeof BroadcastChannel === 'undefined') return () => undefined;
  const channel = new BroadcastChannel(TOKEN_CHANNEL);
  channel.onmessage = (event: MessageEvent<SharedToken>) => receiveSharedToken(event.data);
  tokenChannel = channel;
  return () => {
    channel.close();
    if (tokenChannel === channel) tokenChannel = null;
    latestShared = null;
  };
}

/** Stores a token this tab obtained and hands it to the app's other tabs. */
export function shareAccessToken(token: string): void {
  setAccessToken(token);
  const csrf = readCsrfToken();
  if (!csrf) return;
  tokenChannel?.postMessage({ token, csrf } satisfies SharedToken);
}

async function obtainAccessToken(
  staleToken: string | null,
  csrfAtCall: string | null,
): Promise<string | null> {
  // No CSRF cookie means no refresh session: the request would only be
  // rejected, so skip it.
  const csrf = readCsrfToken();
  if (!csrf) {
    clearAccessToken();
    latestShared = null;
    return null;
  }

  // While this tab waited for the lock, another tab may have refreshed. Its
  // token is the session's current one; refreshing again would rotate the
  // session and revoke that token in every other tab.
  const current = getAccessToken();
  if (current !== null && current !== staleToken) return current;
  let shared =
    latestShared?.csrf === csrf && latestShared.token !== staleToken ? latestShared : null;
  if (!shared && csrf !== csrfAtCall) {
    // The cookie changed while this tab waited, so another tab rotated the
    // session; its token may not have arrived yet.
    shared = await waitForSharedToken(csrf, SHARED_TOKEN_WAIT_MS);
  }
  if (shared) {
    setAccessToken(shared.token);
    return shared.token;
  }

  const response = await sendRequest('/auth/refresh', {
    method: 'POST',
    auth: false,
    headers: csrfHeaders(),
  });
  if (response.status === 401 || response.status === 403) {
    clearAccessToken();
    latestShared = null;
    return null;
  }
  if (!response.ok) {
    // A transient failure (rate limit, outage) says nothing about the
    // session, so the token is kept and the caller sees the error.
    throw await apiErrorFromResponse(response);
  }

  const tokens = await parseResponse<TokenResponse>(response);
  shareAccessToken(tokens.access_token);
  return tokens.access_token;
}

/**
 * Gets an access token to replace `staleToken`, the one the server just
 * rejected (null when this tab has none). Uses a newer token if this or
 * another tab already obtained one, else exchanges the refresh cookie.
 * Concurrent callers in this tab share one attempt. Resolves to null when
 * there is no valid session; throws ApiError when the server could not
 * answer.
 */
export function refreshAccessToken(
  staleToken: string | null = getAccessToken(),
): Promise<string | null> {
  if (!inFlight) {
    const csrfAtCall = readCsrfToken();
    inFlight = withRefreshLock(() => obtainAccessToken(staleToken, csrfAtCall)).finally(() => {
      inFlight = null;
    });
  }
  return inFlight;
}

/**
 * Registers a listener called when an authenticated request fails because
 * the session can no longer be refreshed. Returns an unsubscribe function.
 */
export function onSessionExpired(listener: () => void): () => void {
  expiredListeners.add(listener);
  return () => {
    expiredListeners.delete(listener);
  };
}

export function notifySessionExpired(): void {
  expiredListeners.forEach((listener) => listener());
}
