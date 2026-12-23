import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { jsonResponse, setAuthState } from '@/features/identity/test/fixtures';
import { renderRoutes } from '@/features/identity/test/renderRoutes';

import { DEFAULT_TIMER_SETTINGS, type TimerSettings } from '../api/settingsApi';
import { TimerPreferences } from './TimerPreferences';

describe('TimerPreferences', () => {
  let stored: TimerSettings;
  let failing: boolean;
  let updates: unknown[];
  let answered: Promise<void>;

  beforeEach(() => {
    setAuthState('authenticated');
    stored = DEFAULT_TIMER_SETTINGS;
    failing = false;
    updates = [];
    answered = Promise.resolve();
    vi.stubGlobal(
      'fetch',
      vi.fn<typeof fetch>(async (_input, init) => {
        if (init?.method === 'PATCH') {
          const changes = JSON.parse(String(init.body)) as Partial<TimerSettings>;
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
              <TimerPreferences />
            </QueryClientProvider>
          ),
        },
        { path: '/elsewhere', element: <p>Elsewhere</p> },
      ],
      '/',
    );
  }

  const choose = (label: string, option: string) =>
    userEvent.selectOptions(screen.getByLabelText(label), option);
  const save = () => userEvent.click(screen.getByRole('button', { name: 'Save preferences' }));

  it('shows the saved settings', async () => {
    stored = { ...stored, inspection: '15S', hold_duration_ms: 550, auto_save_solves: false };
    renderForm();
    expect(screen.getByRole('status')).toHaveTextContent('Loading your preferences…');

    expect(await screen.findByLabelText('WCA Inspection')).toHaveDisplayValue('15s');
    expect(screen.getByLabelText('Hold duration')).toHaveDisplayValue('0.55 seconds');
    expect(screen.getByLabelText('Precision')).toHaveDisplayValue('0.01 seconds');
    expect(screen.getByLabelText('Inspection countdown')).toBeChecked();
    expect(screen.getByLabelText('Auto-save solves')).not.toBeChecked();
  });

  it('sends only what was changed', async () => {
    renderForm();
    await screen.findByLabelText('WCA Inspection');

    await choose('Hold duration', '0.00 seconds');
    await choose('Timer start / stop', 'Space release / Space');
    await userEvent.click(screen.getByLabelText('Auto-save solves'));
    await save();

    expect(await screen.findByText('Your preferences have been saved.')).toBeInTheDocument();
    expect(updates).toEqual([
      { hold_duration_ms: 0, stop_trigger: 'SPACE', auto_save_solves: false },
    ]);

    await choose('Precision', '0.001 seconds');
    expect(screen.queryByText('Your preferences have been saved.')).not.toBeInTheDocument();
    await save();

    await waitFor(() => expect(updates[1]).toEqual({ time_precision: 'MILLISECONDS' }));
  });

  it('does not send a setting that was put back', async () => {
    renderForm();
    await screen.findByLabelText('WCA Inspection');

    await choose('Hold duration', '0.55 seconds');
    await choose('Hold duration', '0.30 seconds');
    await choose('Precision', '1 second');
    await save();

    expect(await screen.findByText('Your preferences have been saved.')).toBeInTheDocument();
    expect(updates).toEqual([{ time_precision: 'SECONDS' }]);
  });

  it('does not call a change saved that was made during the save', async () => {
    renderForm();
    await screen.findByLabelText('WCA Inspection');
    await choose('Hold duration', '0.55 seconds');
    const answer = holdUpdates();
    await save();
    await choose('Hold duration', '0.30 seconds');

    answer();

    const button = await screen.findByRole('button', { name: 'Save preferences' });
    expect(screen.queryByText('Your preferences have been saved.')).not.toBeInTheDocument();
    expect(screen.getByLabelText('Hold duration')).toHaveDisplayValue('0.30 seconds');
    await userEvent.click(button);
    await waitFor(() => expect(updates[1]).toEqual({ hold_duration_ms: 300 }));
  });

  it('saves one after the other when the form is left and opened again', async () => {
    const router = renderForm();
    await screen.findByLabelText('WCA Inspection');
    await choose('Precision', '0.001 seconds');
    const answer = holdUpdates();
    await save();
    await act(() => router.navigate('/elsewhere'));
    await act(() => router.navigate('/'));
    await choose('Precision', '1 second');
    await save();
    expect(updates).toHaveLength(1);

    answer();

    expect(await screen.findByText('Your preferences have been saved.')).toBeInTheDocument();
    expect(updates).toEqual([{ time_precision: 'MILLISECONDS' }, { time_precision: 'SECONDS' }]);
    expect(screen.getByLabelText('Precision')).toHaveDisplayValue('1 second');
  });

  it('offers what depends on the inspection only together with it', async () => {
    renderForm();
    await screen.findByLabelText('WCA Inspection');
    const alerts = screen.getByLabelText('Inspection alerts · 8s and 12s');
    const penalties = screen.getByLabelText('Time penalties');
    expect(alerts).toBeDisabled();
    expect(penalties).toBeDisabled();

    await choose('WCA Inspection', '17s');
    expect(alerts).toBeEnabled();
    expect(penalties).toBeDisabled();

    await choose('WCA Inspection', '15s');
    expect(penalties).toBeEnabled();
  });

  it('keeps the changes when they could not be saved, and saves them on another try', async () => {
    renderForm();
    await screen.findByLabelText('WCA Inspection');
    await choose('WCA Inspection', '15s');
    failing = true;
    await save();

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Your preferences were not saved. Try again.',
    );
    expect(screen.getByLabelText('WCA Inspection')).toHaveDisplayValue('15s');

    failing = false;
    await save();

    expect(await screen.findByText('Your preferences have been saved.')).toBeInTheDocument();
    expect(stored.inspection).toBe('15S');
  });

  it('can be loaded again after a failure', async () => {
    failing = true;
    renderForm();
    expect(await screen.findByText('Your preferences could not be loaded.')).toBeInTheDocument();

    failing = false;
    await userEvent.click(screen.getByRole('button', { name: 'Retry' }));

    expect(await screen.findByLabelText('WCA Inspection')).toHaveDisplayValue('Off');
  });
});
