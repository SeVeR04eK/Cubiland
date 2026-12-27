import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { setCsrfCookie } from '@/test/cookies';
import { accessTokenFor } from '@/test/tokens';

import { clearAccessToken, setAccessToken } from './accessToken';
import { ApiError } from './ApiError';
import { apiRequest, REQUEST_TIMEOUT_MS } from './client';

function jsonResponse(status: number, body?: unknown): Response {
  return new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('apiRequest', () => {
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    fetchMock.mockReset();
    vi.unstubAllGlobals();
    clearAccessToken();
    setCsrfCookie(null);
  });

  function lastRequest() {
    const [url, init] = fetchMock.mock.calls.at(-1) ?? [];
    return { url, init: init ?? {}, headers: new Headers(init?.headers) };
  }

  it('sends JSON to the configured base URL with credentials', async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, { ok: true }));

    const result = await apiRequest<{ ok: boolean }>('/things', {
      method: 'POST',
      body: { name: 'cube' },
    });

    expect(result).toEqual({ ok: true });
    const { url, init, headers } = lastRequest();
    expect(url).toBe('/api/v1/things');
    expect(init.method).toBe('POST');
    expect(init.body).toBe('{"name":"cube"}');
    expect(init.credentials).toBe('include');
    expect(headers.get('Content-Type')).toBe('application/json');
    expect(headers.get('Accept-Language')).toBe('en');
  });

  it('sends the in-memory access token as a bearer token', async () => {
    setAccessToken('token-1');
    fetchMock.mockResolvedValue(jsonResponse(200, {}));

    await apiRequest('/me');

    expect(lastRequest().headers.get('Authorization')).toBe('Bearer token-1');
  });

  it('leaves the token out when auth is false', async () => {
    setAccessToken('token-1');
    fetchMock.mockResolvedValue(jsonResponse(200, {}));

    await apiRequest('/public', { auth: false });

    expect(lastRequest().headers.has('Authorization')).toBe(false);
  });

  it('returns undefined for 204 responses', async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 204 }));

    await expect(apiRequest('/logout', { method: 'POST' })).resolves.toBeUndefined();
  });

  it('throws an ApiError with the backend error envelope', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse(422, {
        error: {
          code: 'VALIDATION_ERROR',
          message: 'The request contains invalid data.',
          details: [{ field: 'username', message: 'Too short' }],
        },
      }),
    );

    const error = await apiRequest('/register', { method: 'POST' }).catch((e: unknown) => e);

    expect(error).toBeInstanceOf(ApiError);
    const apiError = error as ApiError;
    expect(apiError.status).toBe(422);
    expect(apiError.code).toBe('VALIDATION_ERROR');
    expect(apiError.fieldError('username')).toBe('Too short');
  });

  it('throws an ApiError for a body that is not JSON', async () => {
    fetchMock.mockResolvedValue(new Response('<html>Bad gateway</html>', { status: 502 }));

    const error = (await apiRequest('/x').catch((e: unknown) => e)) as ApiError;

    expect(error.status).toBe(502);
    expect(error.code).toBe('HTTP_ERROR');
  });

  it('reports a network failure as a network ApiError', async () => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));

    const error = (await apiRequest('/x').catch((e: unknown) => e)) as ApiError;

    expect(error.isNetworkError).toBe(true);
    expect(error.code).toBe('NETWORK_ERROR');
  });

  it('gives up on a server that never answers', async () => {
    const timeout = new AbortController();
    const timeoutSpy = vi.spyOn(AbortSignal, 'timeout').mockReturnValue(timeout.signal);
    fetchMock.mockImplementation(
      (_url, init) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => reject(init.signal?.reason));
        }),
    );

    const request = apiRequest('/x').catch((e: unknown) => e);
    timeout.abort(new DOMException('Timed out', 'TimeoutError'));

    expect(await request).toMatchObject({ isNetworkError: true });
    expect(timeoutSpy).toHaveBeenCalledWith(REQUEST_TIMEOUT_MS);
    timeoutSpy.mockRestore();
  });

  it('treats a timeout the browser reports as an AbortError as a network failure', async () => {
    const body = new ReadableStream({
      start: (stream) => stream.error(new DOMException('Aborted', 'AbortError')),
    });
    fetchMock.mockResolvedValue(new Response(body, { status: 200 }));

    await expect(apiRequest('/x')).rejects.toMatchObject({ isNetworkError: true });
  });

  it("leaves a caller's own abort as it is", async () => {
    const controller = new AbortController();
    controller.abort();
    fetchMock.mockImplementation(async (_url, init) => {
      throw init?.signal?.reason;
    });

    await expect(apiRequest('/x', { signal: controller.signal })).rejects.toMatchObject({
      name: 'AbortError',
    });
  });

  it('does not resend a request with a token of another account', async () => {
    setAccessToken(accessTokenFor('first-user'));
    setCsrfCookie('csrf-1');
    fetchMock.mockImplementation(async (url) =>
      String(url).endsWith('/auth/refresh')
        ? jsonResponse(200, {
            access_token: accessTokenFor('second-user'),
            token_type: 'bearer',
            expires_in: 900,
          })
        : jsonResponse(401),
    );

    const request = apiRequest('/lessons/cross/complete', { method: 'POST' });

    await expect(request).rejects.toMatchObject({ status: 401 });
    const paths = fetchMock.mock.calls.map(([url]) => String(url).replace('/api/v1', ''));
    expect(paths).toEqual(['/lessons/cross/complete', '/auth/refresh']);
  });

  it('does not resend a request with the token of a later session', async () => {
    setAccessToken('first-user');
    setCsrfCookie('csrf-1');
    let answer: (response: Response) => void = () => undefined;
    fetchMock.mockImplementation(
      () =>
        new Promise<Response>((resolve) => {
          answer = resolve;
        }),
    );

    const request = apiRequest('/users/me', { method: 'PATCH', body: { bio: 'Mine' } }).catch(
      (e: unknown) => e,
    );
    clearAccessToken();
    setAccessToken('second-user');
    setCsrfCookie('csrf-2');
    fetchMock.mockResolvedValue(jsonResponse(200, {}));
    answer(jsonResponse(401));

    expect(await request).toMatchObject({ status: 401 });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
