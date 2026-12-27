import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { jsonResponse, setAuthState } from '@/features/identity/test/fixtures';
import { renderRoutes } from '@/features/identity/test/renderRoutes';
import { DEFAULT_TIMER_SETTINGS, type TimerSettings } from '@/features/settings';
import { type Theme, useTheme } from '@/shared/lib/theme';
import { useToastStore } from '@/shared/ui/Toast/toastStore';

import { SettingsPage } from './SettingsPage';

describe('SettingsPage', () => {
  let stored: TimerSettings & { theme: Theme; language: null };
  let failing: boolean;
  let updates: unknown[];
  let answered: Promise<void>;

  beforeEach(() => {
    answered = Promise.resolve();
    useToastStore.setState({ toasts: [] });
    setAuthState('authenticated');
    stored = { ...DEFAULT_TIMER_SETTINGS, theme: 'DEVICE', language: null, inspection: '15S' };
    failing = false;
    updates = [];
    vi.stubGlobal(
      'fetch',
      vi.fn<typeof fetch>(async (_input, init) => {
        if (init?.method === 'PATCH') {
          updates.push(JSON.parse(String(init.body)));
          await answered;
        }
        if (failing) return jsonResponse(503);
        if (init?.method === 'PATCH') stored = { ...stored, ...JSON.parse(String(init.body)) };
        return jsonResponse(200, stored);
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

  function renderPage() {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const element = (
      <QueryClientProvider client={client}>
        <SettingsPage />
      </QueryClientProvider>
    );
    return renderRoutes(
      [
        { path: '/settings', element },
        { path: '/timer', element: <p>Timer</p> },
        { path: '/courses', element: <p>Courses</p> },
      ],
      '/settings',
    );
  }

  const choose = (label: string, option: string) =>
    userEvent.click(
      within(screen.getByRole('radiogroup', { name: label })).getByRole('radio', { name: option }),
    );
  const toggle = (label: string) => userEvent.click(screen.getByRole('switch', { name: label }));
  const loaded = () => screen.findByRole('radiogroup', { name: 'Inspection' });
  const steps = () => screen.getAllByRole('listitem').map((step) => step.textContent);

  it('shows what the settings mean for the next solve, before they are saved', async () => {
    renderPage();
    await loaded();
    expect(steps()).toEqual([
      '15Seconds to plan. You are warned after 8 and 12.',
      '0.00Hold for 0.3 seconds, until the screen turns green.',
      '58.41Any key stops the clock and saves the time.',
    ]);

    await toggle('Alerts');
    await choose('Hold before start', '0.55 s');
    await choose('Stop with', 'Spacebar');
    await choose('Smallest unit', '0.001 s');
    expect(steps()).toEqual([
      '15Seconds to plan.',
      '0.000Hold for 0.55 seconds, until the screen turns green.',
      '58.412The spacebar stops the clock and saves the time.',
    ]);

    await choose('Inspection', 'Off');
    await choose('Hold before start', '0 s');
    await choose('Smallest unit', '1 s');
    await toggle('Save every solve');
    expect(steps()).toEqual([
      '0No time to plan. The clock starts when you let go.',
      '0No need to hold. The screen turns green at once.',
      '58The spacebar stops the clock, you save the time.',
    ]);
    expect(updates).toEqual([]);
  });

  it('shows another theme at once, but only until the page is left without saving it', async () => {
    const router = renderPage();
    await loaded();
    expect(useTheme.getState().trying).toBe('DEVICE');

    await choose('Theme', 'Dark');
    expect(useTheme.getState().trying).toBe('DARK');
    expect(updates).toEqual([]);

    await act(() => router.navigate('/timer'));
    expect(useTheme.getState().trying).toBeUndefined();
  });

  it('saves the theme together with the other settings', async () => {
    renderPage();
    await loaded();
    await choose('Theme', 'Light');
    await choose('Inspection', '17 s');
    await userEvent.click(screen.getByRole('button', { name: 'Save settings' }));

    expect(await screen.findByText('Settings saved')).toBeInTheDocument();
    expect(updates).toEqual([{ theme: 'LIGHT', inspection: '17S' }]);
  });

  it.each<[Partial<TimerSettings>, string]>([
    [{}, 'Plan for 15 seconds, hold for 0.3 seconds, tap anywhere to stop.'],
    [{ hold_duration_ms: 0 }, 'Plan for 15 seconds, let go without waiting, tap anywhere to stop.'],
    [{ inspection: 'OFF' }, 'Hold for 0.3 seconds, tap anywhere to stop.'],
    [
      { inspection: 'OFF', timed_steps: 'CROSS_F2L_LL' },
      'Hold for 0.3 seconds, tap anywhere after each step.',
    ],
    [{ inspection: 'OFF', hold_duration_ms: 0 }, 'Let go without waiting, tap anywhere to stop.'],
  ])('says it in one sentence for a phone with %o', async (settings, sentence) => {
    stored = { ...stored, ...settings };
    renderPage();

    expect(await screen.findByText(sentence)).toBeInTheDocument();
  });

  it('opens the timer without a request when nothing has changed', async () => {
    const router = renderPage();
    await loaded();

    await userEvent.click(screen.getByRole('link', { name: 'Try it' }));

    expect(router.state.location.pathname).toBe('/timer');
    expect(updates).toEqual([]);
  });

  it('saves the changes before it opens the timer', async () => {
    renderPage();
    await loaded();
    await choose('Smallest unit', '1 s');

    await userEvent.click(screen.getByRole('link', { name: 'Try it' }));

    expect(await screen.findByText('Timer')).toBeInTheDocument();
    expect(updates).toEqual([{ time_precision: 'SECONDS' }]);
  });

  it('opens the timer with the settings on the page when an earlier save is still running', async () => {
    renderPage();
    await loaded();
    await choose('Smallest unit', '1 s');
    const answer = holdUpdates();
    await userEvent.click(screen.getByRole('button', { name: 'Save settings' }));
    // As it was before, but the running save changes it.
    await choose('Smallest unit', '0.01 s');
    await userEvent.click(screen.getByRole('link', { name: 'Try it' }));
    expect(screen.queryByText('Timer')).not.toBeInTheDocument();

    answer();

    expect(await screen.findByText('Timer')).toBeInTheDocument();
    expect(updates).toEqual([{ time_precision: 'SECONDS' }, { time_precision: 'CENTISECONDS' }]);
    expect(stored.time_precision).toBe('CENTISECONDS');
  });

  it('does not pull a user back who left before the changes were saved', async () => {
    const router = renderPage();
    await loaded();
    await choose('Smallest unit', '1 s');
    const answer = holdUpdates();
    await userEvent.click(screen.getByRole('link', { name: 'Try it' }));
    await act(() => router.navigate('/courses'));

    answer();

    expect(await screen.findByText('Settings saved')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/courses');
  });

  it('stays when the changes could not be saved for the timer', async () => {
    const router = renderPage();
    await loaded();
    await choose('Smallest unit', '1 s');
    failing = true;

    await userEvent.click(screen.getByRole('link', { name: 'Try it' }));

    expect(await screen.findByText('The settings could not be saved')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/settings');
  });

  it('can be loaded again after a failure', async () => {
    failing = true;
    renderPage();
    expect(
      await screen.findByRole('heading', { name: 'Your settings did not load' }),
    ).toBeInTheDocument();

    failing = false;
    await userEvent.click(screen.getByRole('button', { name: 'Load again' }));

    expect(await loaded()).toBeInTheDocument();
  });
});
