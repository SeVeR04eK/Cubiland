import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { apiRequest, clearAccessToken, setAccessToken } from '@/services/api';

import { jsonResponse, setAuthState, testUser } from '../test/fixtures';
import { useAuthStore } from './authStore';
import { startSessionSync } from './sessionSync';

describe('startSessionSync', () => {
  const fetchMock = vi.fn<typeof fetch>();
  let stop: () => void;
  let otherTab: BroadcastChannel;

  beforeEach(() => {
    vi.stubGlobal('fetch', fetchMock);
    stop = startSessionSync();
    otherTab = new BroadcastChannel('cubiland-auth');
  });

  afterEach(() => {
    stop();
    otherTab.close();
    fetchMock.mockReset();
    vi.unstubAllGlobals();
    clearAccessToken();
  });

  it('signs the tab out when a request finds the session expired', async () => {
    setAuthState('authenticated');
    setAccessToken('expired');
    fetchMock.mockResolvedValue(jsonResponse(401));

    await apiRequest('/users/me').catch(() => undefined);

    expect(useAuthStore.getState()).toMatchObject({
      status: 'anonymous',
      signOutReason: 'expired',
    });
  });

  it('tells other tabs when this tab signs out', async () => {
    setAuthState('authenticated');
    const received = new Promise<unknown>((resolve) => {
      otherTab.onmessage = (event: MessageEvent<{ type: string }>) => {
        if (event.data.type === 'logout') resolve(event.data);
      };
    });

    useAuthStore.setState({ status: 'anonymous', user: null, signOutReason: 'logout' });

    await expect(received).resolves.toEqual({ type: 'logout' });
  });

  it('signs out when another tab signs out', async () => {
    setAuthState('authenticated');
    setAccessToken('access-1');

    otherTab.postMessage({ type: 'logout' });

    await vi.waitFor(() => {
      expect(useAuthStore.getState()).toMatchObject({
        status: 'anonymous',
        signOutReason: 'other-tab',
      });
    });
  });

  it('restores the session when another tab signs in', async () => {
    setAuthState('anonymous');
    const initialize = vi.spyOn(useAuthStore.getState(), 'initialize').mockResolvedValue(undefined);

    otherTab.postMessage({ type: 'login', userId: testUser.id });

    await vi.waitFor(() => expect(initialize).toHaveBeenCalled());
    initialize.mockRestore();
  });

  it('tells other tabs which account signed in', async () => {
    setAuthState('anonymous');
    const received = new Promise<unknown>((resolve) => {
      otherTab.onmessage = (event: MessageEvent) => resolve(event.data);
    });

    setAuthState('authenticated');

    await expect(received).resolves.toEqual({ type: 'login', userId: testUser.id });
  });

  it('ignores a sign-in of the same account', async () => {
    setAuthState('authenticated');
    const initialize = vi.spyOn(useAuthStore.getState(), 'initialize').mockResolvedValue(undefined);
    const probe = new BroadcastChannel('cubiland-auth');
    const delivered = new Promise<void>((resolve) => {
      probe.onmessage = () => setTimeout(resolve, 20);
    });

    otherTab.postMessage({ type: 'login', userId: testUser.id });
    await delivered;
    probe.close();

    expect(initialize).not.toHaveBeenCalled();
    expect(useAuthStore.getState().status).toBe('authenticated');
    initialize.mockRestore();
  });

  it('switches to the account another tab signed in to', async () => {
    setAuthState('authenticated');
    setAccessToken('access-1');
    const initialize = vi.spyOn(useAuthStore.getState(), 'initialize').mockResolvedValue(undefined);

    otherTab.postMessage({ type: 'login', userId: 'another-account' });

    await vi.waitFor(() => expect(initialize).toHaveBeenCalled());
    // The previous account was left first, so its cached data is dropped.
    expect(useAuthStore.getState()).toMatchObject({ status: 'anonymous', user: null });
    initialize.mockRestore();
  });

  it('tells other tabs about a sign-out the server has not confirmed yet', async () => {
    setAuthState('authenticated');
    const received = new Promise<unknown>((resolve) => {
      otherTab.onmessage = (event: MessageEvent<{ type: string }>) => {
        if (event.data.type === 'logout') resolve(event.data);
      };
    });

    useAuthStore.setState({ status: 'anonymous', user: null, signOutReason: 'logout-pending' });

    await expect(received).resolves.toEqual({ type: 'logout' });
  });
});
