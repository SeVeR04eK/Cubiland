import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { setCsrfCookie } from '@/test/cookies';

import { clearAccessToken, getAccessToken, setAccessToken } from './accessToken';
import { ApiError } from './ApiError';
import { apiRequest } from './client';
import { onSessionExpired, refreshAccessToken } from './session';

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
