import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { clearAccessToken, getAccessToken, setAccessToken } from '@/services/api';
import { setCsrfCookie } from '@/test/cookies';

import { jsonResponse, setAuthState, testUser, tokenResponse } from '../test/fixtures';
import { useAuthStore } from './authStore';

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
    clearAccessToken();
    setCsrfCookie(null);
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

    it('reports an error when the server cannot be reached', async () => {
      setCsrfCookie('csrf-1');
      fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));

      await useAuthStore.getState().initialize();

      expect(useAuthStore.getState().status).toBe('error');
    });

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

    it('signs out again when the profile cannot be loaded', async () => {
      route({
        '/auth/login': () => tokenResponse(),
        '/users/me': () => jsonResponse(500),
        '/auth/logout': () => new Response(null, { status: 204 }),
      });

      await expect(
        useAuthStore.getState().login({ identifier: 'speedy', password: 'pw' }),
      ).rejects.toMatchObject({ status: 500 });

      expect(useAuthStore.getState().status).toBe('anonymous');
      expect(getAccessToken()).toBeNull();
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

    it('signs out locally even when the request fails', async () => {
      fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));

      await useAuthStore.getState().logout();

      expect(useAuthStore.getState().status).toBe('anonymous');
      expect(getAccessToken()).toBeNull();
    });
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
