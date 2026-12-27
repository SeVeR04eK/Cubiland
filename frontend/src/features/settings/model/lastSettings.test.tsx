import { QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { jsonResponse, setAuthState, testUser } from '@/features/identity/test/fixtures';
import { createTestClient } from '@/features/solving/test/fixtures';

import { DEFAULT_TIMER_SETTINGS, type TimerSettings } from '../api/settingsApi';
import { useLastSettings, useRememberSettings } from './lastSettings';
import { useTimerSettings } from './useTimerSettings';

const THEIRS: TimerSettings = { ...DEFAULT_TIMER_SETTINGS, inspection: '15S' };

function renderSettings() {
  const client = createTestClient();
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  const hook = renderHook(
    () => {
      useRememberSettings();
      return useTimerSettings();
    },
    { wrapper },
  );
  return () => hook.result.current;
}

describe('useTimerSettings', () => {
  beforeEach(() => useLastSettings.setState({ userId: null, settings: null }));
  afterEach(() => vi.unstubAllGlobals());

  it('knows the settings of the user also without a connection, until they sign out', async () => {
    vi.stubGlobal('fetch', () => Promise.resolve(jsonResponse(200, THEIRS)));
    setAuthState('authenticated');
    renderSettings();
    await waitFor(() => expect(useLastSettings.getState().settings).toEqual(THEIRS));

    act(() => setAuthState('error'));
    expect(renderSettings()()).toEqual(THEIRS);

    act(() => setAuthState('anonymous'));
    expect(renderSettings()()).toEqual(DEFAULT_TIMER_SETTINGS);
    expect(useLastSettings.getState()).toEqual({ userId: null, settings: null });
  });

  it('does not give them to another user', () => {
    vi.stubGlobal('fetch', () => new Promise(() => {}));
    useLastSettings.setState({ userId: 'someone-else', settings: THEIRS });
    setAuthState('authenticated');

    expect(renderSettings()()).toEqual(DEFAULT_TIMER_SETTINGS);

    act(() => useLastSettings.setState({ userId: testUser.id, settings: THEIRS }));
    expect(renderSettings()()).toEqual(THEIRS);
  });
});
