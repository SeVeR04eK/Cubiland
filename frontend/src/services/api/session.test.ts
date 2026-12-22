import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { setCsrfCookie } from '@/test/cookies';

import { clearAccessToken, getAccessToken, setAccessToken } from './accessToken';
import { ApiError } from './ApiError';
import { apiRequest, LATE_ANSWER_LIMIT_MS, REQUEST_TIMEOUT_MS } from './client';
import {
  onSessionExpired,
  refreshAccessToken,
  SHARED_TOKEN_WAIT_MS,
  shareAccessToken,
  startTokenSharing,
} from './session';

function jsonResponse(status: number, body?: unknown): Response {
  return new Response(body === undefined ? null : JSON.stringify(body), { status });
}

function tokenResponse(token: string): Response {
  return jsonResponse(200, { access_token: token, token_type: 'bearer', expires_in: 900 });
}

function isRefresh(url: unknown): boolean {
  return String(url).endsWith('/auth/refresh');
}

describe('refreshAccessToken', () => {
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    vi.stubGlobal('fetch', fetchMock);
    setCsrfCookie('csrf-1');
  });

  afterEach(() => {
    fetchMock.mockReset();
    vi.unstubAllGlobals();
    clearAccessToken();
    setCsrfCookie(null);
  });

  it('exchanges the refresh cookie for an access token, echoing the CSRF cookie', async () => {
    fetchMock.mockResolvedValue(tokenResponse('fresh'));

    await expect(refreshAccessToken()).resolves.toBe('fresh');

    expect(getAccessToken()).toBe('fresh');
    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(url).toBe('/api/v1/auth/refresh');
    expect(init?.method).toBe('POST');
    expect(init?.credentials).toBe('include');
    const headers = new Headers(init?.headers);
    expect(headers.get('X-CSRF-Token')).toBe('csrf-1');
    expect(headers.has('Authorization')).toBe(false);
  });

  it('shares one request between concurrent callers', async () => {
    fetchMock.mockResolvedValue(tokenResponse('fresh'));

    const results = await Promise.all([refreshAccessToken(), refreshAccessToken()]);

    expect(results).toEqual(['fresh', 'fresh']);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('skips the request and resolves to null without a CSRF cookie', async () => {
    setCsrfCookie(null);
    setAccessToken('stale');

    await expect(refreshAccessToken()).resolves.toBeNull();

    expect(fetchMock).not.toHaveBeenCalled();
    expect(getAccessToken()).toBeNull();
  });

  it.each([401, 403])('clears the token and resolves to null on %i', async (status) => {
    setAccessToken('stale');
    fetchMock.mockResolvedValue(jsonResponse(status));

    await expect(refreshAccessToken()).resolves.toBeNull();

    expect(getAccessToken()).toBeNull();
  });

  it('throws on a transient failure and keeps the current token', async () => {
    setAccessToken('current');
    fetchMock.mockResolvedValue(jsonResponse(503));

    await expect(refreshAccessToken()).rejects.toBeInstanceOf(ApiError);

    expect(getAccessToken()).toBe('current');
  });
});

describe('a refresh the server is slow to answer', () => {
  const fetchMock = vi.fn<typeof fetch>();
  let answer: (response: Response) => void;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('fetch', fetchMock);
    setCsrfCookie('csrf-1');
    fetchMock.mockImplementation(
      () =>
        new Promise<Response>((resolve) => {
          answer = resolve;
        }),
    );
  });

  afterEach(() => {
    vi.useRealTimers();
    fetchMock.mockReset();
    vi.unstubAllGlobals();
    clearAccessToken();
    setCsrfCookie(null);
  });

  it('never sends the old cookie again while the rotation is unconfirmed', async () => {
    let lockHeld = false;
    vi.stubGlobal('navigator', {
      locks: {
        request: async (_name: string, task: () => Promise<unknown>) => {
          lockHeld = true;
          return task().finally(() => {
            lockHeld = false;
          });
        },
      },
    });

    const first = expect(refreshAccessToken()).rejects.toMatchObject({ isNetworkError: true });
    await vi.advanceTimersByTimeAsync(REQUEST_TIMEOUT_MS);
    await first;

    // The caller gave up, but the request goes on and keeps other tabs out.
    expect(fetchMock.mock.calls[0]?.[1]?.signal?.aborted).toBe(false);
    expect(lockHeld).toBe(true);

    const second = refreshAccessToken();
    answer(tokenResponse('rotated'));

    await expect(second).resolves.toBe('rotated');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(getAccessToken()).toBe('rotated');
    expect(lockHeld).toBe(false);
  });

  it('gives up on a dead connection, so that a later refresh can run', async () => {
    const limit = new AbortController();
    const limitSpy = vi.spyOn(AbortSignal, 'timeout').mockReturnValue(limit.signal);
    fetchMock.mockImplementationOnce(
      (_url, init) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => reject(init.signal?.reason));
        }),
    );

    const dead = expect(refreshAccessToken()).rejects.toMatchObject({ isNetworkError: true });
    await vi.advanceTimersByTimeAsync(0);
    expect(limitSpy).toHaveBeenCalledWith(LATE_ANSWER_LIMIT_MS);
    limit.abort(new DOMException('Timed out', 'TimeoutError'));
    await dead;
    limitSpy.mockRestore();

    const next = refreshAccessToken();
    await vi.advanceTimersByTimeAsync(0);
    answer(tokenResponse('fresh'));
    await expect(next).resolves.toBe('fresh');
  });

  it.each([200, 401])('leaves a newer session alone when a %i arrives late', async (status) => {
    const old = expect(refreshAccessToken()).rejects.toMatchObject({ code: 'session_ended' });
    await vi.advanceTimersByTimeAsync(0);
    clearAccessToken();
    setAccessToken('newer');

    answer(status === 200 ? tokenResponse('older') : jsonResponse(status));
    await old;

    expect(getAccessToken()).toBe('newer');
  });
});

describe('apiRequest with an expired access token', () => {
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    vi.stubGlobal('fetch', fetchMock);
    setCsrfCookie('csrf-1');
    setAccessToken('expired');
  });

  afterEach(() => {
    fetchMock.mockReset();
    vi.unstubAllGlobals();
    clearAccessToken();
    setCsrfCookie(null);
  });

  it('refreshes the token and retries the request once', async () => {
    fetchMock.mockImplementation(async (url, init) => {
      if (isRefresh(url)) return tokenResponse('fresh');
      const auth = new Headers(init?.headers).get('Authorization');
      return auth === 'Bearer fresh' ? jsonResponse(200, { id: 1 }) : jsonResponse(401);
    });

    await expect(apiRequest('/users/me')).resolves.toEqual({ id: 1 });

    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('refreshes once for parallel requests that all get 401', async () => {
    fetchMock.mockImplementation(async (url, init) => {
      if (isRefresh(url)) return tokenResponse('fresh');
      const auth = new Headers(init?.headers).get('Authorization');
      return auth === 'Bearer fresh' ? jsonResponse(200, {}) : jsonResponse(401);
    });

    await Promise.all([apiRequest('/a'), apiRequest('/b')]);

    expect(fetchMock.mock.calls.filter(([url]) => isRefresh(url))).toHaveLength(1);
  });

  it('notifies session-expired listeners when the session cannot be refreshed', async () => {
    const listener = vi.fn();
    const unsubscribe = onSessionExpired(listener);
    fetchMock.mockResolvedValue(jsonResponse(401));

    const error = (await apiRequest('/users/me').catch((e: unknown) => e)) as ApiError;

    expect(error.status).toBe(401);
    expect(listener).toHaveBeenCalledTimes(1);
    expect(getAccessToken()).toBeNull();
    unsubscribe();
  });

  it('does not refresh for requests sent without auth', async () => {
    fetchMock.mockResolvedValue(jsonResponse(401));

    await expect(apiRequest('/auth/login', { auth: false })).rejects.toBeInstanceOf(ApiError);

    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

describe('sharing tokens between tabs', () => {
  const fetchMock = vi.fn<typeof fetch>();
  let stopSharing: () => void;
  let otherTab: BroadcastChannel;

  beforeEach(() => {
    vi.stubGlobal('fetch', fetchMock);
    setCsrfCookie('csrf-1');
    stopSharing = startTokenSharing();
    otherTab = new BroadcastChannel('cubiland-auth-token');
  });

  afterEach(() => {
    stopSharing();
    otherTab.close();
    fetchMock.mockReset();
    vi.unstubAllGlobals();
    vi.useRealTimers();
    clearAccessToken();
    setCsrfCookie(null);
  });

  it('hands a new token to the other tabs with the current CSRF cookie', async () => {
    const received = new Promise<unknown>((resolve) => {
      otherTab.onmessage = (event: MessageEvent) => resolve(event.data);
    });

    shareAccessToken('fresh');

    expect(getAccessToken()).toBe('fresh');
    await expect(received).resolves.toEqual({ token: 'fresh', csrf: 'csrf-1' });
  });

  it('moves a signed-in tab to the token another tab obtained', async () => {
    setAccessToken('revoked-by-rotation');

    otherTab.postMessage({ token: 'rotated', csrf: 'csrf-1' });

    await vi.waitFor(() => expect(getAccessToken()).toBe('rotated'));
  });

  it('ignores a token shared for an older CSRF cookie', async () => {
    setAccessToken('current');

    otherTab.postMessage({ token: 'old-session', csrf: 'csrf-0' });
    otherTab.postMessage({ token: 'marker', csrf: 'csrf-1' });

    await vi.waitFor(() => expect(getAccessToken()).toBe('marker'));
    // Delivered in order, so the older token was seen and dropped first.
  });

  it('uses a shared token instead of rotating the session again', async () => {
    const probe = new BroadcastChannel('cubiland-auth-token');
    const delivered = new Promise<void>((resolve) => {
      probe.onmessage = () => setTimeout(resolve, 20);
    });

    otherTab.postMessage({ token: 'shared', csrf: 'csrf-1' });
    await delivered;
    probe.close();

    // Signed out, so the token was only kept for the next refresh.
    expect(getAccessToken()).toBeNull();
    await expect(refreshAccessToken(null)).resolves.toBe('shared');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('waits for the token of a tab that refreshed while this one queued', async () => {
    let releaseLock: () => void = () => undefined;
    const lockFree = new Promise<void>((resolve) => {
      releaseLock = resolve;
    });
    vi.stubGlobal('navigator', {
      locks: { request: (_name: string, task: () => Promise<unknown>) => lockFree.then(task) },
    });
    setAccessToken('expired');

    const pending = refreshAccessToken();
    // The other tab holds the lock, rotates the session (new CSRF cookie)
    // and shares its token just after releasing the lock.
    setCsrfCookie('csrf-2');
    releaseLock();
    setTimeout(() => otherTab.postMessage({ token: 'from-other-tab', csrf: 'csrf-2' }), 10);

    await expect(pending).resolves.toBe('from-other-tab');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('refreshes itself when the other tab never shares its token', async () => {
    vi.useFakeTimers();
    let releaseLock: () => void = () => undefined;
    const lockFree = new Promise<void>((resolve) => {
      releaseLock = resolve;
    });
    vi.stubGlobal('navigator', {
      locks: { request: (_name: string, task: () => Promise<unknown>) => lockFree.then(task) },
    });
    fetchMock.mockResolvedValue(tokenResponse('own'));

    const pending = refreshAccessToken();
    setCsrfCookie('csrf-2');
    releaseLock();
    await vi.advanceTimersByTimeAsync(SHARED_TOKEN_WAIT_MS);

    await expect(pending).resolves.toBe('own');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('retries a rejected request with a token another tab shared meanwhile', async () => {
    setAccessToken('expired');
    fetchMock.mockImplementation(async (url, init) => {
      if (isRefresh(url)) throw new Error('must not refresh');
      const auth = new Headers(init?.headers).get('Authorization');
      if (auth === 'Bearer expired') {
        // Another tab rotated the session while this request was in flight.
        setAccessToken('rotated');
        return jsonResponse(401);
      }
      return jsonResponse(200, { ok: true });
    });

    await expect(apiRequest('/users/me')).resolves.toEqual({ ok: true });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('retries again when another tab rotates the session before the retry lands', async () => {
    setAccessToken('expired');
    let refreshes = 0;
    fetchMock.mockImplementation(async (url, init) => {
      if (isRefresh(url)) {
        refreshes += 1;
        return tokenResponse('mine');
      }
      const auth = new Headers(init?.headers).get('Authorization');
      if (auth === 'Bearer mine') {
        // Revoked by the other tab's rotation, whose token has arrived.
        setAccessToken('theirs');
        return jsonResponse(401);
      }
      return auth === 'Bearer theirs' ? jsonResponse(200, { ok: true }) : jsonResponse(401);
    });

    await expect(apiRequest('/users/me')).resolves.toEqual({ ok: true });
    expect(refreshes).toBe(1);
  });
});
