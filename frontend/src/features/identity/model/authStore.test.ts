import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  clearAccessToken,
  getAccessToken,
  REQUEST_TIMEOUT_MS,
  setAccessToken,
} from '@/services/api';
import { setCsrfCookie } from '@/test/cookies';

import { jsonResponse, setAuthState, testUser, tokenResponse } from '../test/fixtures';
import { LOGOUT_TIMEOUT_MS, PENDING_LOGOUT_KEY, useAuthStore } from './authStore';

const fetchMock = vi.fn<typeof fetch>();

function route(handlers: Record<string, () => Response>) {
  fetchMock.mockImplementation(async (url) => {
    const path = String(url).replace('/api/v1', '');
    const handler = handlers[path];
    if (!handler) throw new Error(`Unexpected request to ${path}`);
    return handler();
  });
}

describe('useAuthStore', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', fetchMock);
    setAuthState('unknown');
  });

  afterEach(() => {
    fetchMock.mockReset();
    vi.unstubAllGlobals();
    vi.useRealTimers();
    clearAccessToken();
    setCsrfCookie(null);
    localStorage.clear();
  });

  describe('initialize', () => {
    it('restores the session from the refresh cookie', async () => {
      setCsrfCookie('csrf-1');
      route({
        '/auth/refresh': () => tokenResponse('restored'),
        '/users/me': () => jsonResponse(200, testUser),
      });

      await useAuthStore.getState().initialize();

      expect(useAuthStore.getState()).toMatchObject({ status: 'authenticated', user: testUser });
      expect(getAccessToken()).toBe('restored');
    });

    it('becomes anonymous without a refresh session', async () => {
      await useAuthStore.getState().initialize();

      expect(useAuthStore.getState().status).toBe('anonymous');
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it('becomes anonymous when the refresh is rejected', async () => {
      setCsrfCookie('csrf-1');
      route({ '/auth/refresh': () => jsonResponse(401) });

      await useAuthStore.getState().initialize();

      expect(useAuthStore.getState().status).toBe('anonymous');
    });

    it('finishes an unfinished sign-out instead of restoring the session', async () => {
      setCsrfCookie('csrf-1');
      localStorage.setItem(PENDING_LOGOUT_KEY, '1');
      route({ '/auth/logout': () => new Response(null, { status: 204 }) });

      await useAuthStore.getState().initialize();

      expect(useAuthStore.getState().status).toBe('anonymous');
      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(String(fetchMock.mock.calls[0]?.[0])).toContain('/auth/logout');
      expect(localStorage.getItem(PENDING_LOGOUT_KEY)).toBeNull();
    });

    it('stays signed out while the unfinished sign-out still fails', async () => {
      setCsrfCookie('csrf-1');
      localStorage.setItem(PENDING_LOGOUT_KEY, '1');
      fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));

      await useAuthStore.getState().initialize();

      expect(useAuthStore.getState().status).toBe('anonymous');
      expect(localStorage.getItem(PENDING_LOGOUT_KEY)).toBe('1');
    });

    it('ignores a profile that arrives after another tab signed out', async () => {
      setCsrfCookie('csrf-1');
      let sendProfile: (response: Response) => void = () => undefined;
      fetchMock.mockImplementation(async (url) => {
        if (String(url).endsWith('/auth/refresh')) return tokenResponse('restored');
        return new Promise<Response>((resolve) => {
          sendProfile = resolve;
        });
      });

      const restoring = useAuthStore.getState().initialize();
      await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
      useAuthStore.getState().endSession('other-tab');
      sendProfile(jsonResponse(200, testUser));
      await restoring;

      expect(useAuthStore.getState()).toMatchObject({ status: 'anonymous', user: null });
    });

    it('reports an error when the server cannot be reached', async () => {
      setCsrfCookie('csrf-1');
      fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));

      await useAuthStore.getState().initialize();

      expect(useAuthStore.getState()).toMatchObject({ status: 'error', problem: 'unreachable' });
    });

    it.each([
      [429, 'busy'],
      [503, 'failed'],
    ])('tells an answer with status %i from no answer', async (status, problem) => {
      setCsrfCookie('csrf-1');
      fetchMock.mockImplementation(() => Promise.resolve(jsonResponse(status)));

      await useAuthStore.getState().initialize();

      expect(useAuthStore.getState()).toMatchObject({ status: 'error', problem });
    });

    it.each(['before', 'after'])(
      'uses a slow refresh when retried %s it answers',
      async (order) => {
        vi.useFakeTimers();
        setCsrfCookie('csrf-1');
        let answer: (response: Response) => void = () => undefined;
        const refresh = vi.fn(
          () =>
            new Promise<Response>((resolve) => {
              answer = resolve;
            }),
        );
        fetchMock.mockImplementation(async (url) =>
          String(url).endsWith('/auth/refresh') ? refresh() : jsonResponse(200, testUser),
        );

        const first = useAuthStore.getState().initialize();
        await vi.advanceTimersByTimeAsync(REQUEST_TIMEOUT_MS);
        await first;
        expect(useAuthStore.getState().status).toBe('error');

        const early = order === 'before' ? useAuthStore.getState().initialize() : null;
        answer(tokenResponse('rotated'));
        await vi.advanceTimersByTimeAsync(0);
        await (early ?? useAuthStore.getState().initialize());

        expect(useAuthStore.getState().status).toBe('authenticated');
        expect(getAccessToken()).toBe('rotated');
        expect(refresh).toHaveBeenCalledTimes(1);
      },
    );

    it('sends a single refresh when called twice at once', async () => {
      setCsrfCookie('csrf-1');
      route({
        '/auth/refresh': () => tokenResponse(),
        '/users/me': () => jsonResponse(200, testUser),
      });

      await Promise.all([
        useAuthStore.getState().initialize(),
        useAuthStore.getState().initialize(),
      ]);

      expect(fetchMock.mock.calls.filter(([url]) => String(url).endsWith('/refresh'))).toHaveLength(
        1,
      );
    });
  });

  describe('login', () => {
    beforeEach(() => setAuthState('anonymous'));

    it('stores the token and loads the user', async () => {
      route({
        '/auth/login': () => tokenResponse('signed-in'),
        '/users/me': () => jsonResponse(200, testUser),
      });

      const user = await useAuthStore.getState().login({ identifier: 'speedy', password: 'pw' });

      expect(user).toEqual(testUser);
      expect(useAuthStore.getState().status).toBe('authenticated');
      expect(getAccessToken()).toBe('signed-in');
      const [, init] = fetchMock.mock.calls[0] ?? [];
      expect(init?.body).toBe('{"identifier":"speedy","password":"pw"}');
    });

    it('throws and stays anonymous on bad credentials', async () => {
      route({ '/auth/login': () => jsonResponse(401) });

      await expect(
        useAuthStore.getState().login({ identifier: 'speedy', password: 'wrong' }),
      ).rejects.toMatchObject({ status: 401 });

      expect(useAuthStore.getState().status).toBe('anonymous');
      expect(getAccessToken()).toBeNull();
    });

    /** An answer whose connection breaks after the headers. */
    function brokenAnswer(cookie: string | null): Response {
      if (cookie) setCsrfCookie(cookie);
      return new Response(
        new ReadableStream({ start: (stream) => stream.error(new TypeError('Lost')) }),
      );
    }

    it('shows the session when only the cookies of the answer arrived', async () => {
      setCsrfCookie('csrf-old');
      route({
        '/auth/login': () => brokenAnswer('csrf-new'),
        '/auth/refresh': () => tokenResponse('refreshed'),
        '/users/me': () => jsonResponse(200, testUser),
      });

      // Not a success: the cookies may be of another tab's sign-in.
      await expect(
        useAuthStore.getState().login({ identifier: 'speedy', password: 'pw' }),
      ).rejects.toMatchObject({ isNetworkError: true });

      expect(useAuthStore.getState()).toMatchObject({ status: 'authenticated', user: testUser });
      expect(getAccessToken()).toBe('refreshed');
    });

    it('offers a retry when the session it holds cannot be checked yet', async () => {
      route({
        '/auth/login': () => brokenAnswer('csrf-new'),
        '/auth/refresh': () => jsonResponse(503),
      });

      await expect(
        useAuthStore.getState().login({ identifier: 'speedy', password: 'pw' }),
      ).rejects.toMatchObject({ isNetworkError: true });

      // Not "anonymous": this browser does hold a session.
      expect(useAuthStore.getState().status).toBe('error');
    });

    it('reports a failure when no cookies arrived', async () => {
      setCsrfCookie('csrf-old');
      route({ '/auth/login': () => brokenAnswer(null) });

      await expect(
        useAuthStore.getState().login({ identifier: 'speedy', password: 'pw' }),
      ).rejects.toMatchObject({ isNetworkError: true });

      expect(useAuthStore.getState().status).toBe('anonymous');
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it('clears an unfinished sign-out, whose cookies the new session replaced', async () => {
      localStorage.setItem(PENDING_LOGOUT_KEY, '1');
      route({
        '/auth/login': () => tokenResponse(),
        '/users/me': () => jsonResponse(200, testUser),
      });

      await useAuthStore.getState().login({ identifier: 'speedy', password: 'pw' });

      expect(localStorage.getItem(PENDING_LOGOUT_KEY)).toBeNull();
    });

    it('signs out again when the new session is rejected', async () => {
      route({
        '/auth/login': () => tokenResponse(),
        '/users/me': () => jsonResponse(403),
        '/auth/logout': () => new Response(null, { status: 204 }),
      });

      await expect(
        useAuthStore.getState().login({ identifier: 'speedy', password: 'pw' }),
      ).rejects.toMatchObject({ status: 403 });

      expect(useAuthStore.getState().status).toBe('anonymous');
      expect(getAccessToken()).toBeNull();
    });

    it('keeps the session when the profile is temporarily unavailable', async () => {
      const logout = vi.fn(() => new Response(null, { status: 204 }));
      route({
        '/auth/login': () => tokenResponse(),
        '/users/me': () => jsonResponse(503),
        '/auth/logout': logout,
      });

      await expect(
        useAuthStore.getState().login({ identifier: 'speedy', password: 'pw' }),
      ).rejects.toMatchObject({ status: 503 });

      // The session screen offers a retry; the password is not needed again.
      expect(useAuthStore.getState().status).toBe('error');
      expect(getAccessToken()).not.toBeNull();
      expect(logout).not.toHaveBeenCalled();
    });
  });

  describe('logout', () => {
    beforeEach(() => {
      setAuthState('authenticated');
      setAccessToken('access-1');
      setCsrfCookie('csrf-1');
    });

    it('revokes the session with the CSRF header and clears local state', async () => {
      route({ '/auth/logout': () => new Response(null, { status: 204 }) });

      await useAuthStore.getState().logout();

      expect(useAuthStore.getState()).toMatchObject({
        status: 'anonymous',
        user: null,
        signOutReason: 'logout',
      });
      expect(getAccessToken()).toBeNull();
      const [, init] = fetchMock.mock.calls[0] ?? [];
      expect(new Headers(init?.headers).get('X-CSRF-Token')).toBe('csrf-1');
    });

    it('signs out locally and blocks restoring when the request fails', async () => {
      fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));

      await useAuthStore.getState().logout();

      expect(useAuthStore.getState()).toMatchObject({
        status: 'anonymous',
        signOutReason: 'logout-pending',
      });
      expect(getAccessToken()).toBeNull();
      expect(localStorage.getItem(PENDING_LOGOUT_KEY)).toBe('1');
    });

    it.each([204, 503])('leaves a newer session alone when an old %i arrives', async (status) => {
      let answer: (response: Response) => void = () => undefined;
      fetchMock.mockImplementation(async (url) => {
        const path = String(url);
        if (path.endsWith('/auth/login')) return tokenResponse('newer');
        if (path.endsWith('/users/me')) return jsonResponse(200, testUser);
        return new Promise<Response>((resolve) => {
          answer = resolve;
        });
      });

      const signingOut = useAuthStore.getState().logout();
      useAuthStore.getState().endSession('other-tab');
      await useAuthStore.getState().login({ identifier: 'speedy', password: 'pw' });
      answer(jsonResponse(status));
      await signingOut;

      expect(useAuthStore.getState().status).toBe('authenticated');
      expect(getAccessToken()).toBe('newer');
      expect(localStorage.getItem(PENDING_LOGOUT_KEY)).toBeNull();
    });

    it('gives up waiting for a server that does not answer', async () => {
      vi.useFakeTimers();
      fetchMock.mockImplementation(
        (_url, init) =>
          new Promise<Response>((_resolve, reject) => {
            init?.signal?.addEventListener('abort', () =>
              reject(new DOMException('Aborted', 'AbortError')),
            );
          }),
      );

      const signingOut = useAuthStore.getState().logout();
      await vi.advanceTimersByTimeAsync(LOGOUT_TIMEOUT_MS);
      await signingOut;

      expect(useAuthStore.getState()).toMatchObject({
        status: 'anonymous',
        signOutReason: 'logout-pending',
      });
    });
  });

  describe('logoutAll', () => {
    beforeEach(() => {
      setAuthState('authenticated');
      setAccessToken('access-1');
      setCsrfCookie('csrf-1');
    });

    it('ends the session here too, reading the CSRF cookie again after a refresh', async () => {
      const sent: (string | null)[] = [];
      fetchMock.mockImplementation(async (url, init) => {
        if (String(url).endsWith('/auth/refresh')) {
          // The backend sets a new CSRF cookie with each rotation.
          setCsrfCookie('csrf-2');
          return tokenResponse('access-2');
        }
        const headers = new Headers(init?.headers);
        sent.push(headers.get('X-CSRF-Token'));
        return jsonResponse(headers.get('Authorization') === 'Bearer access-2' ? 204 : 401);
      });

      await useAuthStore.getState().logoutAll();

      expect(sent).toEqual(['csrf-1', 'csrf-2']);
      expect(getAccessToken()).toBeNull();
      expect(useAuthStore.getState()).toMatchObject({
        status: 'anonymous',
        user: null,
        signOutReason: 'logout-all',
      });
    });

    it('throws and stays signed in when the server fails', async () => {
      route({ '/auth/logout-all': () => jsonResponse(503) });

      await expect(useAuthStore.getState().logoutAll()).rejects.toMatchObject({ status: 503 });

      expect(useAuthStore.getState().status).toBe('authenticated');
      expect(getAccessToken()).toBe('access-1');
    });

    it('leaves a newer session alone when an old answer arrives', async () => {
      let answer: (response: Response) => void = () => undefined;
      fetchMock.mockImplementation(async (url) => {
        const path = String(url);
        if (path.endsWith('/auth/login')) return tokenResponse('newer');
        if (path.endsWith('/users/me')) return jsonResponse(200, testUser);
        return new Promise<Response>((resolve) => {
          answer = resolve;
        });
      });

      const signingOut = useAuthStore.getState().logoutAll();
      const rejected = expect(signingOut).rejects.toMatchObject({ code: 'session_ended' });
      useAuthStore.getState().endSession('other-tab');
      await useAuthStore.getState().login({ identifier: 'speedy', password: 'pw' });
      answer(jsonResponse(204));
      await rejected;

      expect(useAuthStore.getState().status).toBe('authenticated');
      expect(getAccessToken()).toBe('newer');
    });

    /** Starts a sign-out whose wait runs out; returns how to settle the request. */
    async function outwaitServer(refresh: () => Response) {
      vi.useFakeTimers();
      let settle: { answer: (response: Response) => void; fail: (error: Error) => void };
      fetchMock.mockImplementation(async (url) => {
        const path = String(url);
        if (path.endsWith('/auth/refresh')) return refresh();
        if (path.endsWith('/auth/login')) return tokenResponse('newer');
        if (path.endsWith('/users/me')) return jsonResponse(200, testUser);
        return new Promise<Response>((answer, fail) => {
          settle = { answer, fail };
        });
      });
      const rejected = expect(useAuthStore.getState().logoutAll()).rejects.toMatchObject({
        code: 'TIMEOUT',
      });
      await vi.advanceTimersByTimeAsync(LOGOUT_TIMEOUT_MS);
      await rejected;
      expect(useAuthStore.getState().status).toBe('authenticated');
      return settle!;
    }

    const refresh = vi.fn(() => tokenResponse('unexpected'));
    beforeEach(() => refresh.mockClear());

    it('signs out when the server confirms after the wait', async () => {
      const server = await outwaitServer(refresh);

      server.answer(jsonResponse(204));
      await vi.advanceTimersByTimeAsync(0);

      // This reason is the one the other tabs are told about.
      expect(useAuthStore.getState()).toMatchObject({
        status: 'anonymous',
        user: null,
        signOutReason: 'logout-all',
      });
      expect(getAccessToken()).toBeNull();
      expect(refresh).not.toHaveBeenCalled();
    });

    it.each([
      ['signs out if the sessions are gone', 401, 'anonymous'],
      ['stays signed in if they are not', 200, 'authenticated'],
      ['stays signed in if the server cannot tell', 503, 'authenticated'],
    ])('checks the session when the answer is lost: %s', async (_name, status, expected) => {
      const server = await outwaitServer(() =>
        status === 200 ? tokenResponse('rotated') : jsonResponse(status),
      );

      server.fail(new TypeError('Failed to fetch'));
      await vi.advanceTimersByTimeAsync(0);

      expect(useAuthStore.getState().status).toBe(expected);
      expect(useAuthStore.getState().signOutReason).toBe(status === 401 ? 'logout-all' : null);
    });

    it.each(['answer', 'fail'] as const)(
      'leaves a newer session alone when an old %s arrives after the wait',
      async (outcome) => {
        const server = await outwaitServer(refresh);
        useAuthStore.getState().endSession('other-tab');
        await useAuthStore.getState().login({ identifier: 'speedy', password: 'pw' });

        if (outcome === 'answer') server.answer(jsonResponse(204));
        else server.fail(new TypeError('Failed to fetch'));
        await vi.advanceTimersByTimeAsync(0);

        expect(refresh).not.toHaveBeenCalled();
        expect(useAuthStore.getState().status).toBe('authenticated');
        expect(getAccessToken()).toBe('newer');
      },
    );

    it.each(['/auth/logout-all', '/auth/refresh'])(
      'gives up and stays signed in when %s does not answer',
      async (silent) => {
        vi.useFakeTimers();
        fetchMock.mockImplementation(async (url) =>
          String(url).endsWith(silent) ? new Promise<Response>(() => undefined) : jsonResponse(401),
        );

        const signingOut = useAuthStore.getState().logoutAll();
        const rejected = expect(signingOut).rejects.toMatchObject({
          code: 'TIMEOUT',
          isNetworkError: true,
        });
        await vi.advanceTimersByTimeAsync(LOGOUT_TIMEOUT_MS);
        await rejected;

        expect(useAuthStore.getState().status).toBe('authenticated');
      },
    );
  });

  it('updateUser replaces the profile of the signed-in user only', () => {
    setAuthState('authenticated');
    const renamed = { ...testUser, display_name: 'Fast Cuber' };

    useAuthStore.getState().updateUser(renamed);
    expect(useAuthStore.getState().user).toEqual(renamed);

    useAuthStore.getState().updateUser({ ...testUser, id: 'someone-else' });
    expect(useAuthStore.getState().user).toEqual(renamed);

    setAuthState('anonymous');
    useAuthStore.getState().updateUser(renamed);
    expect(useAuthStore.getState().user).toBeNull();
  });

  it('endSession records why an authenticated session ended', () => {
    setAuthState('authenticated');
    setAccessToken('access-1');

    useAuthStore.getState().endSession('expired');

    expect(useAuthStore.getState()).toMatchObject({
      status: 'anonymous',
      signOutReason: 'expired',
    });
    expect(getAccessToken()).toBeNull();
  });
});
