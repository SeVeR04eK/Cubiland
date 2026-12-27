import { QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { jsonResponse, setAuthState } from '@/features/identity/test/fixtures';
import { createTestClient } from '@/features/solving/test/fixtures';
import { localTimeZone } from '@/shared/lib/timeZone';

import type { ReminderSchedule } from '../api/remindersApi';
import { LessonReminders } from './LessonReminders';

vi.mock('@/shared/lib/timeZone', async (load) => ({
  ...(await load<typeof import('@/shared/lib/timeZone')>()),
  localTimeZone: vi.fn(() => 'Europe/Warsaw'),
}));

const TUESDAYS: ReminderSchedule = { weekdays: [2, 4], time: '07:30', time_zone: 'Europe/Warsaw' };

/** Answers as the server does; `isDown` makes every request fail. */
function stubReminders(stored: ReminderSchedule | null, isDown = false) {
  const server = { reminder: stored, isDown, saves: [] as (ReminderSchedule | null)[] };
  vi.stubGlobal(
    'fetch',
    vi.fn<typeof fetch>((_input, init) => {
      if (server.isDown) return Promise.reject(new TypeError('Failed to fetch'));
      if (init?.method === 'DELETE') {
        server.reminder = null;
        server.saves.push(null);
        return Promise.resolve(new Response(null, { status: 204 }));
      }
      if (init?.method === 'PUT') {
        server.reminder = JSON.parse(String(init.body)) as ReminderSchedule;
        server.saves.push(server.reminder);
      }
      return Promise.resolve(jsonResponse(200, { reminder: server.reminder }));
    }),
  );
  render(
    <QueryClientProvider client={createTestClient()}>
      <LessonReminders />
    </QueryClientProvider>,
  );
  return server;
}

const isOn = () => screen.getByRole('switch', { name: 'Lesson reminders' });
const day = (name: string) => screen.getByRole('checkbox', { name });

describe('LessonReminders', () => {
  beforeEach(() => setAuthState('authenticated'));
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.mocked(localTimeZone).mockReturnValue('Europe/Warsaw');
  });

  it('is off at first, and begins with three days in the evening', async () => {
    const server = stubReminders(null);
    expect(isOn()).toBeDisabled();
    await waitFor(() => expect(isOn()).toBeEnabled());
    expect(isOn()).not.toBeChecked();
    expect(screen.queryByLabelText('Time')).not.toBeInTheDocument();

    await userEvent.click(isOn());

    expect(isOn()).toBeChecked();
    expect(screen.getByLabelText('Time')).toHaveValue('18:00');
    expect(screen.getByText('Warsaw time')).toBeInTheDocument();
    const days = within(screen.getByRole('group', { name: 'Days' })).getAllByRole('checkbox');
    expect(days.map((item) => (item as HTMLInputElement).checked)).toEqual([
      true,
      false,
      true,
      false,
      true,
      false,
      false,
    ]);
    await waitFor(() =>
      expect(server.saves).toEqual([
        { weekdays: [1, 3, 5], time: '18:00', time_zone: 'Europe/Warsaw' },
      ]),
    );
  });

  it('saves the days one after the other and keeps the last one', async () => {
    const server = stubReminders(TUESDAYS);

    await userEvent.click(await screen.findByRole('checkbox', { name: 'Monday' }));
    await userEvent.click(day('Thursday'));
    await userEvent.click(day('Tuesday'));

    await waitFor(() =>
      expect(server.saves.map((saved) => saved?.weekdays)).toEqual([[1, 2, 4], [1, 2], [1]]),
    );
    expect(day('Monday')).toBeChecked();
    expect(day('Monday')).toBeDisabled();
    expect(day('Sunday')).toBeEnabled();
  });

  it('saves the time once it has been typed', async () => {
    const server = stubReminders(TUESDAYS);
    const time = await screen.findByLabelText('Time');

    await userEvent.clear(time);
    await userEvent.tab();
    // Without a time, the old one stays.
    expect(time).toHaveValue('07:30');
    expect(server.saves).toEqual([]);

    await userEvent.clear(time);
    await userEvent.type(time, '20:15{Enter}');
    await waitFor(() =>
      expect(server.saves).toEqual([
        { weekdays: [2, 4], time: '20:15', time_zone: 'Europe/Warsaw' },
      ]),
    );
    expect(time).toHaveFocus();
    expect(screen.queryByText(/This device is on/)).not.toBeInTheDocument();
  });

  it('stays in its time zone until the user chooses that of the device', async () => {
    vi.mocked(localTimeZone).mockReturnValue('America/New_York');
    const server = stubReminders(TUESDAYS);

    await userEvent.click(await screen.findByRole('checkbox', { name: 'Monday' }));
    await waitFor(() => expect(server.reminder?.time_zone).toBe('Europe/Warsaw'));
    expect(screen.getByText('Warsaw time')).toBeInTheDocument();
    expect(screen.getByText(/This device is on New York time\./)).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Use that' }));
    expect(await screen.findByText('New York time')).toBeInTheDocument();
    expect(server.reminder).toEqual({
      weekdays: [1, 2, 4],
      time: '07:30',
      time_zone: 'America/New_York',
    });
    expect(screen.queryByText(/This device is on/)).not.toBeInTheDocument();
  });

  it('can be turned off', async () => {
    const server = stubReminders(TUESDAYS);
    await waitFor(() => expect(isOn()).toBeChecked());

    await userEvent.click(isOn());

    await waitFor(() => expect(server.saves).toEqual([null]));
    expect(isOn()).not.toBeChecked();
    expect(screen.queryByLabelText('Time')).not.toBeInTheDocument();
  });

  it('shows what is stored again when a change fails', async () => {
    const server = stubReminders(TUESDAYS);
    const time = await screen.findByLabelText('Time');
    server.isDown = true;

    await userEvent.clear(time);
    await userEvent.type(time, '20:15{Enter}');
    await waitFor(() => expect(time).toHaveValue('07:30'));

    await userEvent.click(day('Monday'));
    await waitFor(() => expect(day('Monday')).not.toBeChecked());
    expect(server.saves).toEqual([]);
  });

  it('says if the reminders could not be loaded', async () => {
    const server = stubReminders(TUESDAYS, true);
    const again = await screen.findByRole('button', { name: 'Load again' });
    expect(isOn()).toBeDisabled();

    server.isDown = false;
    await userEvent.click(again);

    await waitFor(() => expect(isOn()).toBeChecked());
    expect(again).not.toBeInTheDocument();
  });
});
