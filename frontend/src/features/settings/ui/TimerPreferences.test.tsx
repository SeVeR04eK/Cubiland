import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { jsonResponse, setAuthState } from '@/features/identity/test/fixtures';
import { renderRoutes } from '@/features/identity/test/renderRoutes';

import { useToastStore } from '@/shared/ui/Toast/toastStore';

import { DEFAULT_TIMER_SETTINGS, type Preferences, timerSettingsQuery } from '../api/settingsApi';
import { useTimerPreferences } from '../model/useTimerPreferences';
import { TimerPreferences } from './TimerPreferences';

function PreferencesForm() {
  const { data } = useQuery(timerSettingsQuery());
  return <TimerPreferences form={useTimerPreferences(data)} />;
}

describe('TimerPreferences', () => {
  let stored: Preferences;
  let failing: boolean;
  let updates: unknown[];
  let answered: Promise<void>;

  beforeEach(() => {
    useToastStore.setState({ toasts: [] });
    setAuthState('authenticated');
    stored = { ...DEFAULT_TIMER_SETTINGS, theme: 'DEVICE', language: null };
    failing = false;
    updates = [];
    answered = Promise.resolve();
    vi.stubGlobal(
      'fetch',
      vi.fn<typeof fetch>(async (_input, init) => {
        if (init?.method === 'PATCH') {
          const changes = JSON.parse(String(init.body)) as Partial<Preferences>;
          updates.push(changes);
          await answered;
          if (!failing) stored = { ...stored, ...changes };
        }
        return failing ? jsonResponse(400) : jsonResponse(200, stored);
      }),
    );
  });

  afterEach(() => vi.unstubAllGlobals());

  /** Updates are not answered until the returned function is called. */
  function holdUpdates() {
    let answer = () => {};
    answered = new Promise((resolve) => (answer = resolve));
    return () => answer();
  }

  function renderForm() {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    return renderRoutes(
      [
        {
          path: '/',
          element: (
            <QueryClientProvider client={client}>
              <PreferencesForm />
            </QueryClientProvider>
          ),
        },
        { path: '/elsewhere', element: <p>Elsewhere</p> },
      ],
      '/',
    );
  }

  const choice = (label: string, option: string) =>
    within(screen.getByRole('radiogroup', { name: label })).getByRole('radio', { name: option });
  const choose = (label: string, option: string) => userEvent.click(choice(label, option));
  const save = () => userEvent.click(screen.getByRole('button', { name: 'Save settings' }));
  const loaded = () => screen.findByRole('radiogroup', { name: 'Inspection' });
  const saved = () => screen.findByText('Settings saved');

  it('shows the saved settings', async () => {
    stored = { ...stored, inspection: '15S', hold_duration_ms: 550, auto_save_solves: false };
    renderForm();
    expect(screen.getByRole('status')).toHaveTextContent('Loading your settings');
    expect(screen.getByRole('button', { name: 'Save settings' })).toBeDisabled();

    await loaded();
    expect(choice('Inspection', '15 s')).toBeChecked();
    expect(choice('Hold before start', '0.55 s')).toBeChecked();
    expect(choice('Smallest unit', '0.01 s')).toBeChecked();
    expect(screen.getByRole('switch', { name: 'Show the countdown' })).toBeChecked();
    expect(screen.getByRole('switch', { name: 'Save every solve' })).not.toBeChecked();
    expect(screen.getByRole('switch', { name: 'Alerts' })).toHaveAccessibleDescription(
      'A call after 8 and after 12 seconds.',
    );
  });

  it('sends only what was changed', async () => {
    renderForm();
    await loaded();

    await choose('Hold before start', '0 s');
    await choose('Stop with', 'Spacebar');
    await choose('Time each step', '4 steps');
    await userEvent.click(screen.getByRole('switch', { name: 'Save every solve' }));
    await save();

    expect(await saved()).toBeInTheDocument();
    expect(updates).toEqual([
      {
        hold_duration_ms: 0,
        stop_trigger: 'SPACE',
        timed_steps: 'CROSS_F2L_OLL_PLL',
        auto_save_solves: false,
      },
    ]);

    await choose('Smallest unit', '0.001 s');
    await save();

    await waitFor(() => expect(updates[1]).toEqual({ time_precision: 'MILLISECONDS' }));
  });

  it('does not send a setting that was put back', async () => {
    renderForm();
    await loaded();

    await choose('Hold before start', '0.55 s');
    await choose('Hold before start', '0.3 s');
    await choose('Smallest unit', '1 s');
    await save();

    expect(await saved()).toBeInTheDocument();
    expect(updates).toEqual([{ time_precision: 'SECONDS' }]);
  });

  it('does not call a change saved that was made during the save', async () => {
    renderForm();
    await loaded();
    await choose('Hold before start', '0.55 s');
    const answer = holdUpdates();
    await save();
    await choose('Hold before start', '0.3 s');

    answer();

    const button = await screen.findByRole('button', { name: 'Save settings' });
    await waitFor(() => expect(button).not.toHaveAttribute('aria-disabled', 'true'));
    expect(screen.queryByText('Settings saved')).not.toBeInTheDocument();
    expect(choice('Hold before start', '0.3 s')).toBeChecked();
    await userEvent.click(button);
    await waitFor(() => expect(updates[1]).toEqual({ hold_duration_ms: 300 }));
  });

  it('saves one after the other when the form is left and opened again', async () => {
    const router = renderForm();
    await loaded();
    await choose('Smallest unit', '0.001 s');
    const answer = holdUpdates();
    await save();
    await act(() => router.navigate('/elsewhere'));
    await act(() => router.navigate('/'));
    await choose('Smallest unit', '1 s');
    await save();
    expect(updates).toHaveLength(1);

    answer();

    expect(await saved()).toBeInTheDocument();
    expect(updates).toEqual([{ time_precision: 'MILLISECONDS' }, { time_precision: 'SECONDS' }]);
    expect(choice('Smallest unit', '1 s')).toBeChecked();
  });

  it('offers what depends on the inspection only together with it', async () => {
    renderForm();
    await loaded();
    const alerts = screen.getByRole('switch', { name: 'Alerts' });
    const lateStart = choice('Late start', 'By hand');
    expect(alerts).toBeDisabled();
    expect(lateStart).toBeDisabled();

    await choose('Inspection', '17 s');
    expect(alerts).toBeEnabled();
    expect(lateStart).toBeDisabled();

    await choose('Inspection', '15 s');
    expect(lateStart).toBeEnabled();
  });

  it('keeps the changes when they could not be saved, and saves them on another try', async () => {
    renderForm();
    await loaded();
    await choose('Inspection', '15 s');
    failing = true;
    await save();

    expect(await screen.findByText('The settings could not be saved')).toBeInTheDocument();
    expect(choice('Inspection', '15 s')).toBeChecked();

    failing = false;
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));

    expect(await saved()).toBeInTheDocument();
    expect(stored.inspection).toBe('15S');
  });

  it('says that a save failed also after the page is left', async () => {
    const router = renderForm();
    await loaded();
    await choose('Smallest unit', '1 s');
    failing = true;
    const answer = holdUpdates();
    await save();
    await act(() => router.navigate('/elsewhere'));

    answer();

    expect(await screen.findByText('The settings could not be saved')).toBeInTheDocument();
  });
});
