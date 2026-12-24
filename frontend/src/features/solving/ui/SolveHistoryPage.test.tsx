import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { setAuthState, testUser } from '@/features/identity/test/fixtures';

import { HISTORY_PAGE } from '../api/queries';
import { selectSession } from '../model/selectedSession';
import { addUnsavedSolve, useUnsavedSolves } from '../model/unsavedSolves';
import {
  renderTimer,
  resetSolvingStores,
  session,
  storedSolve,
  stubSolvingApi,
} from '../test/fixtures';

// jsdom has no web workers, so the scrambles are made up here.
vi.mock('../lib/generateScramble', () => ({ generateScramble: async () => "R U R'" }));

const HISTORY = '/timer/history';
/** The history with the solves of every session. */
const ALL = `${HISTORY}?session=all`;

const rows = () =>
  within(screen.getByRole('table', { name: 'Saved solves' }))
    .getAllByRole('row')
    .slice(1);
/** What the rows say, without the hidden text of their links and the badge. */
const cells = () =>
  rows().map((row) =>
    within(row)
      .getAllByRole('cell')
      .slice(1, 3)
      .map((cell) => cell.textContent?.replace(/PB$/, '')),
  );
const detailsOf = (result: string) =>
  screen.findByRole('link', {
    name: new RegExp(`^View details of ${result.replace('+', '\\+')},`),
  });
const dialog = (name = 'Solve details') => screen.findByRole('dialog', { name });

/** Two sessions with three solves, newest first. */
function stubHistory() {
  const api = stubSolvingApi([session('one-handed', 'One-handed'), session('main', 'Session 1')]);
  api.solves = [
    storedSolve('solve-3', 'main', { duration_ms: 48_619, solved_at: '2026-11-11T10:42:00' }),
    storedSolve('solve-2', 'one-handed', { duration_ms: 62_450, penalty: 'PLUS_TWO' }),
    storedSolve('solve-1', 'main', { duration_ms: 20_000, penalty: 'DNF' }),
  ];
  return api;
}

const requested = (api: ReturnType<typeof stubSolvingApi>, request: string) =>
  api.requests.filter((item) => item.request === request).length;

describe('SolveHistoryPage', () => {
  beforeEach(() => {
    resetSolvingStores();
    setAuthState('authenticated');
  });

  afterEach(() => vi.unstubAllGlobals());

  describe('the personal best', () => {
    const badges = () =>
      rows()
        .filter((row) => within(row).queryByTitle('Personal best'))
        .map((row) => within(row).getAllByRole('cell')[2]?.textContent);

    it('has a badge in the list and in its details', async () => {
      stubHistory();
      renderTimer(ALL);
      await waitFor(() => expect(badges()).toEqual(['48.61PB']));

      await userEvent.click(await detailsOf('48.61'));
      expect(within(await dialog()).getByTitle('Personal best')).toBeInTheDocument();
    });

    it('is that of all sessions, so other solves have no badge', async () => {
      const api = stubHistory();
      renderTimer('/timer/history?session=one-handed');
      await screen.findByRole('table');
      await waitFor(() => expect(requested(api, 'GET /statistics/overview')).toBe(1));
      expect(badges()).toEqual([]);

      await userEvent.click(await detailsOf('1:04.45+'));
      expect(within(await dialog()).queryByTitle('Personal best')).not.toBeInTheDocument();
    });

    it('moves to the next fastest solve when it becomes a DNF', async () => {
      stubHistory();
      renderTimer(ALL);
      await userEvent.click(await detailsOf('48.61'));
      const details = within(await dialog());

      await userEvent.click(details.getByRole('button', { name: 'DNF' }));

      await waitFor(() => expect(badges()).toEqual(['1:04.45+PB']));
      expect(details.queryByTitle('Personal best')).not.toBeInTheDocument();
    });
  });

  describe('list', () => {
    it('shows the solves of every session, with their penalties applied', async () => {
      stubHistory();
      renderTimer(ALL);

      await screen.findByRole('table');
      await waitFor(() =>
        expect(cells()).toEqual([
          ['Session 1', '48.61'],
          ['One-handed', '1:04.45+'],
          ['Session 1', 'DNF'],
        ]),
      );
      // The tabs lead back to the timer.
      expect(screen.getByRole('link', { name: 'Timer' })).toHaveAttribute('href', '/timer');
      expect(screen.queryByRole('link', { name: 'Open timer' })).not.toBeInTheDocument();
    });

    it('sends a user without solves to the timer', async () => {
      stubSolvingApi();
      renderTimer(HISTORY);

      expect(await screen.findByText(/^No solves saved yet/)).toBeInTheDocument();
      expect(screen.getByRole('link', { name: 'Open timer' })).toHaveAttribute('href', '/timer');
    });

    it('can be loaded again after a failure', async () => {
      const api = stubHistory();
      api.failures['GET /solves'] = 'network-error';
      renderTimer(HISTORY);
      expect(await screen.findByText('Your solve history could not be loaded.')).toBeVisible();

      api.failures = {};
      await userEvent.click(screen.getByRole('button', { name: 'Retry' }));

      expect(await screen.findByRole('table')).toBeInTheDocument();
    });

    it('loads older solves on request, also after a failure', async () => {
      const api = stubHistory();
      api.solves = Array.from({ length: HISTORY_PAGE + 1 }, (_, index) =>
        storedSolve(`solve-${index}`, 'main', { duration_ms: 10_000 + index * 10 }),
      );
      renderTimer(ALL);
      expect(
        await screen.findByText(`${HISTORY_PAGE} of ${HISTORY_PAGE + 1} solves`),
      ).toBeVisible();

      api.failures['GET /solves'] = 'network-error';
      await userEvent.click(screen.getByRole('button', { name: 'Show more' }));
      expect(await screen.findByText('More solves could not be loaded.')).toBeInTheDocument();
      expect(rows()).toHaveLength(HISTORY_PAGE);

      api.failures = {};
      await userEvent.click(screen.getByRole('button', { name: 'Show more' }));
      await waitFor(() => expect(rows()).toHaveLength(HISTORY_PAGE + 1));
      expect(screen.queryByRole('button', { name: 'Show more' })).not.toBeInTheDocument();
    });

    it('says what is not saved yet, and saves it on request', async () => {
      const api = stubSolvingApi();
      api.failures['POST /solves'] = 'network-error';
      addUnsavedSolve({ ...storedSolve('solve-1', 'session-1'), user_id: testUser.id });
      renderTimer(HISTORY);

      // Not the empty state: that would look as if the solve was lost.
      expect(await screen.findByText('1 solve is not saved yet.')).toBeInTheDocument();
      expect(screen.getByText('No solves saved yet.')).toBeInTheDocument();

      api.failures = {};
      await userEvent.click(screen.getByRole('button', { name: 'Retry save' }));

      expect(await detailsOf('12.34')).toBeInTheDocument();
      expect(screen.queryByText('1 solve is not saved yet.')).not.toBeInTheDocument();
    });
  });

  describe('sessions', () => {
    it('starts with the session that is chosen in the timer', async () => {
      stubHistory();
      selectSession(testUser.id, 'main');
      renderTimer(HISTORY);

      expect(screen.getByRole('status')).toHaveTextContent('Loading your solve history…');
      expect(await screen.findByRole('combobox', { name: 'Session' })).toHaveDisplayValue(
        'Session 1',
      );
      await waitFor(() =>
        expect(cells()).toEqual([
          ['Session 1', '48.61'],
          ['Session 1', 'DNF'],
        ]),
      );
    });

    it('starts with the newest session when none is chosen', async () => {
      const api = stubHistory();
      renderTimer(HISTORY);

      await screen.findByRole('table');
      expect(cells()).toEqual([['One-handed', '1:04.45+']]);
      // The session was not known before, so nothing else was loaded first.
      expect(requested(api, 'GET /solves')).toBe(1);
    });

    it('offers the other sessions when the current one is empty', async () => {
      const api = stubHistory();
      api.sessions = [session('new', 'Feet'), ...api.sessions];
      renderTimer(HISTORY);

      expect(await screen.findByText('No solves in this session yet.')).toBeInTheDocument();
      expect(screen.getByRole('combobox', { name: 'Session' })).toHaveDisplayValue('Feet');
    });

    it('can be loaded again when the sessions could not be loaded', async () => {
      const api = stubHistory();
      api.failures['GET /solve-sessions'] = 'network-error';
      renderTimer(HISTORY);
      expect(await screen.findByText('Your solve history could not be loaded.')).toBeVisible();

      api.failures = {};
      await userEvent.click(screen.getByRole('button', { name: 'Retry' }));

      expect(await screen.findByRole('table')).toBeInTheDocument();
    });

    it('shows the solves of another session and keeps the choice in the address', async () => {
      stubHistory();
      const { router } = renderTimer(HISTORY);
      const filter = await screen.findByRole('combobox', { name: 'Session' });

      await userEvent.selectOptions(filter, 'Session 1');
      await waitFor(() =>
        expect(cells()).toEqual([
          ['Session 1', '48.61'],
          ['Session 1', 'DNF'],
        ]),
      );
      expect(router.state.location.search).toBe('?session=main');

      await userEvent.click(await detailsOf('DNF'));
      await userEvent.click(within(await dialog()).getByRole('button', { name: 'Close' }));
      expect(router.state.location.search).toBe('?session=main');

      await userEvent.selectOptions(filter, 'All sessions');
      await waitFor(() => expect(rows()).toHaveLength(3));
      expect(router.state.location.search).toBe('?session=all');
    });

    it('can choose a session without solves, and another after it', async () => {
      const api = stubHistory();
      api.sessions = [session('new', 'Feet'), ...api.sessions];
      renderTimer(ALL);
      const filter = await screen.findByRole('combobox', { name: 'Session' });

      await userEvent.selectOptions(filter, 'Feet');
      expect(await screen.findByText('No solves in this session yet.')).toBeInTheDocument();

      await userEvent.selectOptions(filter, 'One-handed');
      expect(await detailsOf('1:04.45+')).toBeInTheDocument();
    });

    it.each(['All sessions', 'Session 1'])(
      'does not call %s empty while it loads after an empty session',
      async (name) => {
        const api = stubHistory();
        api.sessions = [session('new', 'Feet'), ...api.sessions];
        renderTimer(HISTORY);
        await screen.findByText('No solves in this session yet.');

        api.failures['GET /solves'] = 'pending';
        await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Session' }), name);

        expect(await screen.findByText('Loading these solves…')).toBeInTheDocument();
        expect(screen.queryByText(/^No solves/)).not.toBeInTheDocument();
        expect(screen.getByRole('combobox', { name: 'Session' })).toHaveDisplayValue(name);
      },
    );

    it('can retry a session that could not be loaded', async () => {
      const api = stubHistory();
      renderTimer(HISTORY);
      const filter = await screen.findByRole('combobox', { name: 'Session' });

      api.failures['GET /solves'] = 'network-error';
      await userEvent.selectOptions(filter, 'Session 1');
      expect(await screen.findByText('These solves could not be loaded.')).toBeInTheDocument();

      api.failures = {};
      await userEvent.click(screen.getByRole('button', { name: 'Retry' }));
      await waitFor(() => expect(rows()).toHaveLength(2));
    });

    it('shows the current session when the address names a deleted one', async () => {
      stubHistory();
      renderTimer(`${HISTORY}?session=deleted`);

      expect(await screen.findByRole('combobox', { name: 'Session' })).toHaveDisplayValue(
        'One-handed',
      );
      await waitFor(() => expect(cells()).toEqual([['One-handed', '1:04.45+']]));
    });

    it('does not show the solves of a session that was just deleted', async () => {
      const api = stubHistory();
      const { router } = renderTimer(ALL);
      await screen.findByRole('table');

      await userEvent.click(screen.getByRole('link', { name: 'Timer' }));
      await userEvent.click(await screen.findByRole('button', { name: 'Sessions' }));
      const sessions = within(await dialog('Sessions'));
      await userEvent.click(await sessions.findByRole('button', { name: 'Delete Session 1' }));
      await userEvent.click(screen.getByRole('button', { name: 'Confirm delete' }));
      await waitFor(() => expect(api.solves).toHaveLength(1));
      await userEvent.click(
        within(await dialog('Sessions')).getByRole('button', { name: 'Close' }),
      );
      api.failures['GET /solves'] = 'pending';
      // The list that was loaded before.
      await act(() => router.navigate(ALL));

      expect(await screen.findByText('Loading these solves…')).toBeInTheDocument();
      expect(screen.queryByRole('table')).not.toBeInTheDocument();
    });

    it('offers no choice when there is only one session', async () => {
      const api = stubSolvingApi();
      api.solves = [storedSolve('solve-1', 'session-1')];
      renderTimer(HISTORY);

      await screen.findByRole('table');
      expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
    });
  });

  describe('details', () => {
    it('open over the list without another request, and close with Back', async () => {
      const api = stubHistory();
      const { router } = renderTimer(ALL);

      await userEvent.click(await detailsOf('48.61'));

      const details = within(await dialog());
      expect(details.getByText('48.61')).toBeInTheDocument();
      expect(details.getByText('11 Nov 2026 · 10:42')).toBeInTheDocument();
      expect(details.getByText('Session 1')).toBeInTheDocument();
      expect(details.getByText("R U R'")).toBeInTheDocument();
      expect(router.state.location.pathname).toBe('/timer/history/solve-3');
      expect(requested(api, 'GET /solves/solve-3')).toBe(0);

      await act(() => router.navigate(-1));
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
      expect(rows()).toHaveLength(3);
    });

    it('leave nothing behind for Back when they are closed', async () => {
      stubHistory();
      const { router } = renderTimer('/timer');
      await userEvent.click(await screen.findByRole('link', { name: 'History' }));

      await userEvent.click(await detailsOf('1:04.45+'));
      const close = within(await dialog()).getByRole('button', { name: 'Close' });
      // A double click, before the list is back.
      act(() => {
        close.click();
        close.click();
      });
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
      expect(router.state.location.pathname).toBe(HISTORY);

      // Forward opens them again, and they can be closed again.
      await act(() => router.navigate(1));
      await userEvent.click(within(await dialog()).getByRole('button', { name: 'Close' }));
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
      expect(router.state.location.pathname).toBe(HISTORY);

      await act(() => router.navigate(-1));
      expect(router.state.location.pathname).toBe('/timer');
    });

    it('open from an address for a solve that is not in the list', async () => {
      const api = stubHistory();
      api.solves = [
        ...Array.from({ length: HISTORY_PAGE }, (_, index) => storedSolve(`new-${index}`, 'main')),
        ...api.solves,
      ];
      renderTimer(`${HISTORY}/solve-1`);

      const details = within(await dialog());
      expect(details.getByText('Loading the solve…')).toBeInTheDocument();
      expect(await details.findByText('DNF', { selector: 'p' })).toBeInTheDocument();
      expect(details.getByText('Did not finish. The timer stopped at 20.00 s.')).toBeVisible();

      await userEvent.click(details.getByRole('button', { name: 'Close' }));
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    });

    it('say when the solve does not exist', async () => {
      stubHistory();
      const { router } = renderTimer(`${HISTORY}/unknown?session=all`);

      expect(await screen.findByText('This solve could not be found.')).toBeInTheDocument();
      await userEvent.click(screen.getByRole('button', { name: 'Back to history' }));

      expect(router.state.location.pathname).toBe(HISTORY);
    });

    it('can be loaded again after a failure', async () => {
      const api = stubHistory();
      api.failures = { 'GET /solves': 'pending', 'GET /solves/solve-1': 'network-error' };
      renderTimer(`${HISTORY}/solve-1`);
      expect(await screen.findByText('This solve could not be loaded.')).toBeInTheDocument();

      api.failures = {};
      await userEvent.click(screen.getByRole('button', { name: 'Retry' }));

      expect(
        await screen.findByText('Did not finish. The timer stopped at 20.00 s.'),
      ).toBeVisible();
    });
  });

  describe('penalty', () => {
    it('can be corrected, which keeps the measured time', async () => {
      const api = stubHistory();
      renderTimer(ALL);
      await userEvent.click(await detailsOf('48.61'));
      const details = within(await dialog());

      await userEvent.click(details.getByRole('button', { name: '+2' }));

      expect(await details.findByText('50.61+')).toBeInTheDocument();
      expect(
        details.getByText('With 2 seconds added. The timer stopped at 48.61 s.'),
      ).toBeInTheDocument();
      expect(api.solves[0]).toMatchObject({ duration_ms: 48_619, penalty: 'PLUS_TWO' });
      await userEvent.click(details.getByRole('button', { name: 'Close' }));
      expect(cells()[0]).toEqual(['Session 1', '50.61+']);
    });

    it('stays as it was when it cannot be saved', async () => {
      const api = stubHistory();
      api.failures['PATCH /solves/solve-3'] = 'network-error';
      renderTimer(ALL);
      await userEvent.click(await detailsOf('48.61'));
      const details = within(await dialog());

      await userEvent.click(details.getByRole('button', { name: 'DNF' }));

      expect(
        await details.findByText('Your change was not saved. The existing solve is unchanged.'),
      ).toBeInTheDocument();
      expect(details.getByText('48.61')).toBeInTheDocument();
      expect(details.getByRole('button', { name: 'DNF' })).toHaveAttribute('aria-pressed', 'false');

      // The message belongs to this solve only.
      await userEvent.click(details.getByRole('button', { name: 'Close' }));
      await userEvent.click(await detailsOf('DNF'));
      expect(within(await dialog()).queryByText(/was not saved/)).not.toBeInTheDocument();
    });

    it.each(['the list', 'its address'])(
      'says when a solve opened from %s was deleted meanwhile',
      async (from) => {
        const api = stubHistory();
        if (from === 'its address') {
          api.failures['GET /solves'] = 'pending';
          renderTimer(`${HISTORY}/solve-3`);
        } else {
          renderTimer(ALL);
          await userEvent.click(await detailsOf('48.61'));
          // It must not depend on the list being loaded again.
          api.failures['GET /solves'] = 'pending';
        }
        await screen.findByText('48.61', { selector: 'p' });
        api.solves = api.solves.filter(({ id }) => id !== 'solve-3');

        await userEvent.click(screen.getByRole('button', { name: '+2' }));

        expect(await screen.findByText('This solve could not be found.')).toBeInTheDocument();
      },
    );
  });

  describe('deleting', () => {
    async function openDelete(result: string) {
      await userEvent.click(await detailsOf(result));
      await userEvent.click(within(await dialog()).getByRole('button', { name: 'Delete solve' }));
      return within(await dialog('Delete solve?'));
    }

    it('asks first, and Cancel goes back to the details', async () => {
      const api = stubHistory();
      renderTimer(ALL);

      const confirm = await openDelete('48.61');
      expect(confirm.getByText(/48\.61 · 11 Nov 2026, 10:42/)).toBeInTheDocument();
      await userEvent.click(confirm.getByRole('button', { name: 'Cancel' }));

      expect(await dialog()).toBeInTheDocument();
      expect(api.solves).toHaveLength(3);
    });

    it('removes the solve from the list and the session', async () => {
      const api = stubHistory();
      const { router } = renderTimer(ALL);

      const confirm = await openDelete('48.61');
      await userEvent.click(confirm.getByRole('button', { name: 'Confirm delete' }));

      expect(await screen.findByText('Solve deleted')).toBeInTheDocument();
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(router.state.location.pathname).toBe(HISTORY);
      await waitFor(() => expect(rows()).toHaveLength(2));
      expect(screen.getByRole('heading', { name: 'Saved solves' })).toHaveFocus();
      expect(api.solves.map(({ id }) => id)).toEqual(['solve-2', 'solve-1']);
      // It is known to be gone, so it is not looked up.
      expect(requested(api, 'GET /solves/solve-3')).toBe(0);
    });

    it('is counted at once, also when more solves were loaded', async () => {
      const api = stubSolvingApi();
      api.solves = Array.from({ length: 2 * HISTORY_PAGE + 1 }, (_, index) =>
        storedSolve(`solve-${index}`, 'session-1', { duration_ms: 10_000 + index * 10 }),
      );
      renderTimer(HISTORY);
      await userEvent.click(await screen.findByRole('button', { name: 'Show more' }));
      await screen.findByText('100 of 101 solves');

      const confirm = await openDelete('10.00');
      api.failures['GET /solves'] = 'pending';
      await userEvent.click(confirm.getByRole('button', { name: 'Confirm delete' }));

      expect(await screen.findByText('99 of 100 solves')).toBeInTheDocument();
    });

    it('ends in the empty state after the last solve', async () => {
      const api = stubSolvingApi();
      api.solves = [storedSolve('solve-1', 'session-1')];
      renderTimer(ALL);

      const confirm = await openDelete('12.34');
      await userEvent.click(confirm.getByRole('button', { name: 'Confirm delete' }));

      expect(await screen.findByText(/^No solves saved yet/)).toBeInTheDocument();
    });

    it('keeps the solve and says so when it fails', async () => {
      const api = stubHistory();
      api.failures['DELETE /solves/solve-3'] = 'network-error';
      renderTimer(ALL);

      const confirm = await openDelete('48.61');
      await userEvent.click(confirm.getByRole('button', { name: 'Confirm delete' }));

      expect(
        await confirm.findByText('The solve was not deleted. Try again in a moment.'),
      ).toBeInTheDocument();
      expect(api.solves).toHaveLength(3);
    });

    it('counts a solve that was deleted meanwhile as deleted', async () => {
      const api = stubHistory();
      renderTimer(ALL);
      const confirm = await openDelete('48.61');
      api.solves = api.solves.filter(({ id }) => id !== 'solve-3');

      await userEvent.click(confirm.getByRole('button', { name: 'Confirm delete' }));

      expect(await screen.findByText('Solve deleted')).toBeInTheDocument();
    });

    it('asks again for the next solve after Back has closed the question', async () => {
      stubHistory();
      const { router } = renderTimer(ALL);
      await openDelete('48.61');

      await act(() => router.navigate(-1));
      await userEvent.click(await detailsOf('48.61'));

      expect(await dialog()).toBeInTheDocument();
      expect(screen.queryByRole('dialog', { name: 'Delete solve?' })).not.toBeInTheDocument();
    });

    it('does not bring the solve back with the next save', async () => {
      const api = stubHistory();
      // Its save reached the server, but the answer was lost.
      addUnsavedSolve({ ...storedSolve('solve-3', 'main'), user_id: testUser.id });
      renderTimer(ALL);

      const confirm = await openDelete('48.61');
      await userEvent.click(confirm.getByRole('button', { name: 'Confirm delete' }));
      await screen.findByText('Solve deleted');

      expect(useUnsavedSolves.getState().solves).toEqual([]);
      expect(api.solves).toHaveLength(2);
    });
  });
});
