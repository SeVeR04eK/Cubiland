import { QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { jsonResponse, setAuthState } from '@/features/identity/test/fixtures';
import { createTestClient } from '@/features/solving/test/fixtures';
import { changeLanguage, LANGUAGE_CODES } from '@/shared/i18n';

import { DEFAULT_TIMER_SETTINGS, timerSettingsQuery } from '../api/settingsApi';
import { useUserLanguage } from './useUserLanguage';

vi.mock('@/shared/i18n', async (original) => ({
  ...(await original<typeof import('@/shared/i18n')>()),
  LANGUAGE_CODES: ['en'],
  changeLanguage: vi.fn(),
}));

const codes = LANGUAGE_CODES as string[];

function renderLanguage(language: string | null) {
  const settings = { ...DEFAULT_TIMER_SETTINGS, theme: 'DEVICE', language };
  const request = vi.fn<typeof fetch>(() => Promise.resolve(jsonResponse(200, settings)));
  vi.stubGlobal('fetch', request);
  const client = createTestClient();
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  renderHook(() => useUserLanguage(), { wrapper });
  const updates = () =>
    request.mock.calls.flatMap(([, init]) =>
      init?.method === 'PATCH' ? [JSON.parse(String(init.body)) as unknown] : [],
    );
  return { client, request, updates };
}

describe('useUserLanguage', () => {
  beforeEach(() => {
    vi.mocked(changeLanguage).mockClear();
    setAuthState('authenticated');
  });

  afterEach(() => {
    codes.length = 1;
    vi.unstubAllGlobals();
  });

  it('shows the app in the language of the user, but not while they use it', async () => {
    const { client } = renderLanguage('en');
    await waitFor(() => expect(changeLanguage).toHaveBeenCalledExactlyOnceWith('en'));

    // Another device has changed it.
    act(() => {
      client.setQueryData(timerSettingsQuery().queryKey, (known) => known && { ...known });
    });

    expect(changeLanguage).toHaveBeenCalledOnce();
  });

  it('tells the server the language once there is a choice', async () => {
    codes.push('pl');
    const { updates } = renderLanguage(null);

    await waitFor(() => expect(updates()).toEqual([{ language: 'en' }]));
    expect(changeLanguage).not.toHaveBeenCalled();
  });

  it('has nothing to tell while there is only one', async () => {
    const { request, updates } = renderLanguage(null);
    await waitFor(() => expect(request).toHaveBeenCalled());
    await act(() => Promise.resolve());

    expect(updates()).toEqual([]);
  });

  it('leaves the language alone that a newer version of the app knows', async () => {
    codes.push('pl');
    const { request, updates } = renderLanguage('xx');
    await waitFor(() => expect(request).toHaveBeenCalled());
    await act(() => Promise.resolve());

    expect(changeLanguage).not.toHaveBeenCalled();
    expect(updates()).toEqual([]);
  });

  it('asks nothing for visitors', () => {
    setAuthState('anonymous');
    const { request } = renderLanguage('en');

    expect(request).not.toHaveBeenCalled();
  });
});
