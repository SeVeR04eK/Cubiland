import { clearAccessToken, setAccessToken } from './accessToken';
import { apiErrorFromResponse } from './ApiError';
import { parseResponse, sendRequest } from './client';
import { csrfHeaders, readCsrfToken } from './csrf';

export interface TokenResponse {
  access_token: string;
  token_type: string;
  expires_in: number;
}

const REFRESH_LOCK = 'cubiland-auth-refresh';

let inFlight: Promise<string | null> | null = null;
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

async function requestNewAccessToken(): Promise<string | null> {
  // No CSRF cookie means no refresh session: the request would only be
  // rejected, so skip it.
  if (!readCsrfToken()) {
    clearAccessToken();
    return null;
  }

  const response = await sendRequest('/auth/refresh', {
    method: 'POST',
    auth: false,
    headers: csrfHeaders(),
  });
  if (response.status === 401 || response.status === 403) {
    clearAccessToken();
    return null;
  }
  if (!response.ok) {
    // A transient failure (rate limit, outage) says nothing about the
    // session, so the token is kept and the caller sees the error.
    throw await apiErrorFromResponse(response);
  }

  const tokens = await parseResponse<TokenResponse>(response);
  setAccessToken(tokens.access_token);
  return tokens.access_token;
}

/**
 * Exchanges the refresh cookie for a new access token. Concurrent callers in
 * this tab share one request. Resolves to null when there is no valid
 * session; throws ApiError when the server could not answer.
 */
export function refreshAccessToken(): Promise<string | null> {
  inFlight ??= withRefreshLock(requestNewAccessToken).finally(() => {
    inFlight = null;
  });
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
