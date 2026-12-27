import { QueryClientProvider, useQuery } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';

import { jsonResponse, setAuthState } from '@/features/identity/test/fixtures';
import { createTestClient } from '@/features/solving/test/fixtures';
import { changeLanguage } from '@/shared/i18n';

import { DEFAULT_TIMER_SETTINGS, type Preferences, timerSettingsQuery } from '../api/settingsApi';
import { useTimerPreferences } from '../model/useTimerPreferences';
import { TimerPreferences } from './TimerPreferences';

vi.mock('@/shared/i18n', async (original) => ({
  ...(await original<typeof import('@/shared/i18n')>()),
  LANGUAGE_CODES: ['en', 'pl'],
  languageOf: (code: string) => ({ name: { en: 'English', pl: 'Polski' }[code] }),
  changeLanguage: vi.fn(),
}));

function Form() {
  const { data } = useQuery(timerSettingsQuery());
  return <TimerPreferences form={useTimerPreferences(data)} />;
}

afterEach(() => vi.unstubAllGlobals());

it('changes the language once it is saved', async () => {
  setAuthState('authenticated');
  let stored: Preferences = { ...DEFAULT_TIMER_SETTINGS, theme: 'DEVICE', language: null };
  vi.stubGlobal(
    'fetch',
    vi.fn<typeof fetch>((_input, init) => {
      if (init?.body) stored = { ...stored, ...(JSON.parse(String(init.body)) as object) };
      return Promise.resolve(jsonResponse(200, stored));
    }),
  );
  render(
    <QueryClientProvider client={createTestClient()}>
      <Form />
    </QueryClientProvider>,
  );
  expect(await screen.findByRole('radio', { name: 'English' })).toBeChecked();

  await userEvent.click(screen.getByRole('radio', { name: 'Polski' }));
  expect(changeLanguage).not.toHaveBeenCalled();
  await userEvent.click(screen.getByRole('button', { name: 'Save settings' }));

  await waitFor(() => expect(changeLanguage).toHaveBeenCalledExactlyOnceWith('pl'));
  expect(stored.language).toBe('pl');
});
