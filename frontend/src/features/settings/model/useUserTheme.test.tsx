import { QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { jsonResponse, setAuthState } from '@/features/identity/test/fixtures';
import { createTestClient } from '@/features/solving/test/fixtures';
import { setTheme, useTheme } from '@/shared/lib/theme';

import { DEFAULT_TIMER_SETTINGS } from '../api/settingsApi';
import { useUserTheme } from './useUserTheme';

function renderTheme(answer: () => Response) {
  const request = vi.fn<typeof fetch>(() => Promise.resolve(answer()));
  vi.stubGlobal('fetch', request);
  const client = createTestClient();
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  renderHook(() => useUserTheme(), { wrapper });
  return request;
}

describe('useUserTheme', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    setTheme('DEVICE');
  });

  it('takes on the theme of the user, and that of the device when they sign out', async () => {
    setAuthState('authenticated');
    renderTheme(() => jsonResponse(200, { ...DEFAULT_TIMER_SETTINGS, theme: 'DARK' }));
    await waitFor(() => expect(useTheme.getState().theme).toBe('DARK'));

    act(() => setAuthState('anonymous'));

    expect(useTheme.getState().theme).toBe('DEVICE');
  });

  it('keeps what the browser remembers while the session is checked, and without an answer', async () => {
    setAuthState('unknown');
    act(() => setTheme('DARK'));
    const request = renderTheme(() => jsonResponse(500));
    expect(request).not.toHaveBeenCalled();

    act(() => setAuthState('authenticated'));

    await waitFor(() => expect(request).toHaveBeenCalled());
    expect(useTheme.getState().theme).toBe('DARK');
  });
});
