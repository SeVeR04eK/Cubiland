import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { apiRequest, clearAccessToken, setAccessToken } from '@/services/api';

import { jsonResponse, setAuthState } from '../test/fixtures';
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

    otherTab.postMessage({ type: 'login' });

    await vi.waitFor(() => expect(initialize).toHaveBeenCalled());
    initialize.mockRestore();
  });
});
