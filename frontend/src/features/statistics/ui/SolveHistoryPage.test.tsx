import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { setAuthState, testUser } from '@/features/identity/test/fixtures';
import { HISTORY_PAGE } from '@/features/solving/api/queries';
import { addUnsavedSolve, useUnsavedSolves } from '@/features/solving/model/unsavedSolves';
import {
  resetSolvingStores,
  session,
  storedSolve,
  stubPhone,
  stubSolvingApi,
} from '@/features/solving/test/fixtures';

import { renderStatistics, solvesOf } from '../test/fixtures';

const HISTORY = '/statistics/history';

/** Two sessions with four solves on two days, newest first. */
function stubHistory() {
  const api = stubSolvingApi([session('one-handed', 'One-handed'), session('main', 'Session 1')]);
  api.solves = [
    storedSolve('solve-4', 'main', { duration_ms: 50_000, solved_at: '2026-11-12T10:44:00' }),
    storedSolve('solve-3', 'main', { duration_ms: 48_619, solved_at: '2026-11-12T10:42:00' }),
    storedSolve('solve-2', 'one-handed', {
      duration_ms: 62_450,
      penalty: 'PLUS_TWO',
      solved_at: '2026-11-11T18:01:00',
    }),
    storedSolve('solve-1', 'main', {
      duration_ms: 20_000,
      penalty: 'DNF',
      solved_at: '2026-11-11T18:00:00',
    }),
  ];
  return api;
}

const day = (name: string) => screen.getByRole('region', { name });
const times = (name: string) =>
  within(day(name))
    .getAllByRole('link')
    .map((link) => link.firstElementChild?.textContent);
const row = (time: string) => screen.findByRole('link', { name: new RegExp(`^${time}`) });
const details = () => within(screen.getByRole('region', { name: 'Open solve' }));
const openTime = (time: string) => details().findByRole('heading', { name: time });
const requested = (api: ReturnType<typeof stubSolvingApi>, request: string) =>
  api.requests.filter((item) => item.request === request).length;

describe('SolveHistoryPage', () => {
  beforeEach(() => {
    // Dates of the same year are written without it.
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-24T09:00:00') });
    resetSolvingStores();
    setAuthState('authenticated');
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  describe('the list', () => {
    it('has the solves of every session by day, with the mean of each day', async () => {
      stubHistory();
      renderStatistics(HISTORY);

      expect(await screen.findByRole('heading', { level: 1 })).toHaveTextContent('Solve history');
      await waitFor(() => expect(times('12 November')).toEqual(['50.00', '48.61PB']));
      expect(day('12 November')).toHaveTextContent('Session 1, 2 solvesmean 49.31');
      expect(times('11 November')).toEqual(['1:04.45+', 'DNF']);
      expect(day('11 November')).toHaveTextContent(
        'One-handed and Session 1, 2 solvesmean 1:04.45',
      );
    });

    it('shows the solves of one session on request', async () => {
      stubHistory();
      const { address } = renderStatistics(HISTORY);
      await row('48');

      await userEvent.click(screen.getByRole('button', { name: 'One-handed' }));

      await waitFor(() =>
        expect(screen.queryByRole('region', { name: '12 November' })).not.toBeInTheDocument(),
      );
      expect(times('11 November')).toEqual(['1:04.45+']);
      expect(address()).toBe(`${HISTORY}?session=one-handed`);
      expect(await openTime('1:04.45+')).toBeInTheDocument();
    });

    it('has the solves of one cube at a time', async () => {
      const api = stubHistory();
      api.sessions = [session('big', 'Big', 'CUBE_4'), ...api.sessions];
      api.solves = [
        storedSolve('big-1', 'big', {
          duration_ms: 90_000,
          scramble: 'Rw U Fw2',
          solved_at: '2026-11-13T10:00:00',
        }),
        ...api.solves,
      ];
      const { address } = renderStatistics(HISTORY);
      await row('48');
      expect(screen.queryByRole('region', { name: '13 November' })).not.toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'All 3×3×3' })).toHaveAttribute(
        'aria-pressed',
        'true',
      );

      await userEvent.click(screen.getByRole('button', { name: 'All 4×4×4' }));

      await waitFor(() => expect(times('13 November')).toEqual(['1:30.00PB']));
      expect(address()).toBe(`${HISTORY}?cube=4x4x4`);
      expect(await openTime('1:30.00')).toBeInTheDocument();
      expect(screen.queryByRole('region', { name: '12 November' })).not.toBeInTheDocument();
    });

    it('loads earlier days on request', async () => {
      const api = stubSolvingApi([session('main', 'Session 1')]);
      api.solves = [
        ...solvesOf(Array<number>(HISTORY_PAGE).fill(20_000)),
        storedSolve('early', 'main', { solved_at: '2026-10-01T10:00:00' }),
      ];
      renderStatistics(HISTORY);
      await screen.findByRole('region', { name: '11 November' });
      expect(screen.queryByRole('region', { name: '1 October' })).not.toBeInTheDocument();

      api.failures['GET /solves'] = 'network-error';
      await userEvent.click(screen.getByRole('button', { name: 'Show earlier days' }));
      const again = await screen.findByRole('button', {
        name: 'Earlier days did not load. Try again',
      });
      delete api.failures['GET /solves'];
      await userEvent.click(again);

      expect(await screen.findByRole('region', { name: '1 October' })).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /earlier days/i })).not.toBeInTheDocument();
    });

    it('begins around the solve that the user came for', async () => {
      const api = stubSolvingApi([session('main', 'Session 1')]);
      api.solves = solvesOf(Array.from({ length: 200 }, (_, index) => 20_000 + index * 10));
      const centred = vi.spyOn(Element.prototype, 'scrollIntoView');
      renderStatistics(`${HISTORY}/main-60`);

      // 25 newer ones above it, and nothing said about the whole day.
      expect(await row('20.59')).toHaveAttribute('aria-current', 'true');
      expect(times('11 November')).toHaveLength(HISTORY_PAGE);
      expect(times('11 November')[0]).toBe('20.84');
      expect(screen.queryByText(/mean/)).not.toBeInTheDocument();
      expect(await details().findByText(/solve 60,/)).toBeInTheDocument();
      await waitFor(() => expect(centred).toHaveBeenCalledOnce());
      expect(centred.mock.contexts[0]).toBe(await row('20.59'));

      // Another one of the list stays where it is.
      await userEvent.click(await row('20.70'));
      expect(await details().findByText(/solve 71,/)).toBeInTheDocument();
      await userEvent.click(await row('20.59'));
      expect(centred).toHaveBeenCalledOnce();
      centred.mockRestore();
    });

    it.each([
      { what: 'the number of newer solves', answered: 0 },
      { what: 'the list', answered: 1 },
    ])('still begins there when $what had to be loaded again', async ({ answered }) => {
      const api = stubSolvingApi([session('main', 'Session 1')]);
      api.solves = solvesOf(Array.from({ length: 200 }, (_, index) => 20_000 + index * 10));
      let left = answered;
      Object.defineProperty(api.failures, 'GET /solves', {
        configurable: true,
        get: () => (left-- > 0 ? undefined : 'network-error'),
      });
      renderStatistics(`${HISTORY}/main-60`);
      await screen.findByRole('heading', { name: 'Your solve history did not load' });

      delete api.failures['GET /solves'];
      await userEvent.click(screen.getByRole('button', { name: 'Load again' }));

      expect(await row('20.59')).toHaveAttribute('aria-current', 'true');
      expect(times('11 November')[0]).toBe('20.84');
    });

    it('loads later days on request, up to the newest solve', async () => {
      const api = stubSolvingApi([session('main', 'Session 1')]);
      api.solves = solvesOf(Array.from({ length: 200 }, (_, index) => 20_000 + index * 10));
      renderStatistics(`${HISTORY}/main-140`);
      await row('21.39');
      expect(times('11 November')[0]).toBe('21.64');

      api.failures['GET /solves'] = 'network-error';
      await userEvent.click(screen.getByRole('button', { name: 'Show later days' }));
      const again = await screen.findByRole('button', {
        name: 'Later days did not load. Try again',
      });
      delete api.failures['GET /solves'];
      await userEvent.click(again);

      await waitFor(() => expect(times('11 November')[0]).toBe('21.99'));
      expect(times('11 November')).toHaveLength(HISTORY_PAGE + 35);
      expect(new Set(times('11 November')).size).toBe(HISTORY_PAGE + 35);
      expect(screen.queryByRole('button', { name: /later days/i })).not.toBeInTheDocument();
    });

    it('begins with the newest solve again without one in the address', async () => {
      const api = stubSolvingApi([session('main', 'Session 1')]);
      api.solves = solvesOf(Array.from({ length: 200 }, (_, index) => 20_000 + index * 10));
      const { router } = renderStatistics(`${HISTORY}/main-60`);
      await row('20.59');

      await act(() => router.navigate(HISTORY));

      expect(await row('21.99')).toHaveAttribute('aria-current', 'true');
      expect(screen.queryByRole('button', { name: 'Show later days' })).not.toBeInTheDocument();
    });

    it('leads a user without solves to the timer', async () => {
      stubSolvingApi([session('main', 'Session 1')]);
      renderStatistics(HISTORY);

      expect(await screen.findByRole('heading', { name: 'No solves yet' })).toBeInTheDocument();
      expect(screen.getByRole('link', { name: 'Open timer' })).toHaveAttribute('href', '/timer');
    });

    it('can be loaded again after a failure', async () => {
      const api = stubHistory();
      api.failures['GET /solves'] = 'network-error';
      renderStatistics(HISTORY);
      await screen.findByRole('heading', { name: 'Your solve history did not load' });

      delete api.failures['GET /solves'];
      await userEvent.click(screen.getByRole('button', { name: 'Load again' }));

      expect(await row('48')).toBeInTheDocument();
    });

    it('stays with a message when it could not be updated', async () => {
      const api = stubHistory();
      const { client } = renderStatistics(HISTORY);
      await row('48');

      api.failures['GET /solves'] = 'network-error';
      await client.invalidateQueries({ queryKey: ['solves', 'history'] });

      expect(
        await screen.findByText('Your solve history could not be updated'),
      ).toBeInTheDocument();
      expect(await row('48')).toBeInTheDocument();
    });
  });

  describe('the open solve', () => {
    it('is shown in full with a scramble that no program can read', async () => {
      const api = stubHistory();
      api.solves[0]!.scramble = 'turn the top face clockwise by 90 degrees';
      renderStatistics(HISTORY);

      expect(await openTime('50.00')).toBeInTheDocument();
      expect(
        details().getByText('Scramble: turn the top face clockwise by 90 degrees'),
      ).toBeInTheDocument();
    });

    it('is the newest until another one is chosen', async () => {
      stubHistory();
      const { router, address } = renderStatistics(HISTORY);
      expect(await openTime('50.00')).toBeInTheDocument();
      expect(await row('50')).toHaveAttribute('aria-current', 'true');

      await userEvent.click(await row('48'));

      expect(await openTime('48.61')).toBeInTheDocument();
      expect(details().getByText('Personal best')).toBeInTheDocument();
      expect(details().getByText(/^Session 1/)).toHaveTextContent(
        'Session 1, solve 2, 12 November at 10:42',
      );
      expect(details().getByText("Scramble: R U R'")).toBeInTheDocument();
      expect(await row('48')).toHaveAttribute('aria-current', 'true');
      expect(address()).toBe(`${HISTORY}/solve-3`);
      expect(router.state.historyAction).toBe('REPLACE');
    });

    it('is found by its address, also when the list does not have it yet', async () => {
      const api = stubSolvingApi([session('main', 'Session 1')]);
      api.solves = solvesOf(
        Array.from({ length: HISTORY_PAGE + 5 }, (_, index) => 20_000 + index * 10),
      );
      renderStatistics(`${HISTORY}/main-3`);

      expect(await openTime('20.02')).toBeInTheDocument();
      expect(await details().findByText(/solve 3,/)).toBeInTheDocument();
    });

    it('shows how long each step took, if it was timed in steps', async () => {
      const api = stubHistory();
      const [newest] = api.solves;
      Object.assign(newest!, { step_ends_ms: [10_000, 30_000, 45_000] });
      renderStatistics(HISTORY);
      await openTime('50.00');

      const steps = within(details().getByRole('region', { name: 'Steps' }));
      expect(steps.getAllByRole('listitem').map((step) => step.textContent)).toEqual([
        'Cross10.0020%',
        'F2L20.0040%',
        'OLL15.0030%',
        'PLL5.0010%',
      ]);

      await userEvent.click(await row('48'));
      expect(await openTime('48.61')).toBeInTheDocument();
      expect(details().queryByRole('region', { name: 'Steps' })).not.toBeInTheDocument();
    });

    it('names the best averages that it is part of', async () => {
      const api = stubSolvingApi([session('main', 'Session 1')]);
      api.solves = solvesOf([20_000, 12_000, 14_000, 13_000, 11_000]);
      renderStatistics(`${HISTORY}/main-5`);

      expect(await details().findByText('Best Ao5, left out as the fastest')).toBeInTheDocument();
      const averages = within(details().getByRole('region', { name: 'Averages it belongs to' }));
      expect(averages.getAllByRole('listitem')[0]).toHaveTextContent('Best Mo312.66');
      expect(averages.getByRole('link', { name: /best Mo3/ })).toHaveAttribute(
        'href',
        '/statistics/mo3',
      );
    });

    it('can be one that does not exist', async () => {
      stubHistory();
      renderStatistics(`${HISTORY}/gone`);

      expect(await screen.findByRole('alert')).toHaveTextContent('This solve does not exist');
      expect(screen.getByRole('link', { name: 'Go to the newest solve' })).toHaveAttribute(
        'href',
        HISTORY,
      );
    });

    it('can be loaded again after a failure', async () => {
      const api = stubHistory();
      api.solves = [
        ...solvesOf(Array<number>(HISTORY_PAGE).fill(20_000)),
        storedSolve('early', 'main', { solved_at: '2026-10-01T10:00:00' }),
      ];
      api.failures['GET /solves/early'] = 'network-error';
      renderStatistics(`${HISTORY}/early`);
      expect(await screen.findByRole('alert')).toHaveTextContent('This solve did not load');

      delete api.failures['GET /solves/early'];
      await userEvent.click(screen.getByRole('button', { name: 'Load again' }));

      expect(await openTime('12.34')).toBeInTheDocument();
    });
  });

  describe('the penalty', () => {
    it('can be corrected, which keeps the measured time', async () => {
      const api = stubHistory();
      renderStatistics(`${HISTORY}/solve-3`);
      await openTime('48.61');

      await userEvent.click(details().getByRole('button', { name: '+2' }));

      expect(await openTime('50.61+')).toBeInTheDocument();
      expect(details().getByText('The clock stopped at 48.61 s.')).toBeInTheDocument();
      expect(times('12 November')[1]).toMatch(/^50\.61\+/);
      await waitFor(() =>
        expect(api.solves[1]).toMatchObject({ duration_ms: 48_619, penalty: 'PLUS_TWO' }),
      );
    });

    it('is shown at once and taken back when it could not be saved', async () => {
      const api = stubHistory();
      api.failures['PATCH /solves/solve-3'] = 'network-error';
      renderStatistics(`${HISTORY}/solve-3`);
      await openTime('48.61');

      await userEvent.click(details().getByRole('button', { name: 'DNF' }));

      expect(await screen.findByText('The penalty could not be changed')).toBeInTheDocument();
      expect(await openTime('48.61')).toBeInTheDocument();
      expect(details().getByRole('button', { name: 'DNF' })).toHaveAttribute(
        'aria-pressed',
        'false',
      );
    });

    it('stays the last one chosen while earlier changes are saved', async () => {
      const api = stubHistory();
      const releaseFirst = api.hold('PATCH /solves/solve-3');
      renderStatistics(`${HISTORY}/solve-3`);
      await openTime('48.61');

      // Pressed again, it takes the penalty back.
      for (let press = 1; press <= 3; press += 1) {
        await userEvent.click(details().getByRole('button', { name: '+2' }));
      }
      const releaseOthers = api.hold('PATCH /solves/solve-3');
      releaseFirst();
      await waitFor(() => expect(requested(api, 'PATCH /solves/solve-3')).toBe(2));
      const releaseLast = api.hold('PATCH /solves/solve-3');
      releaseOthers();
      await waitFor(() => expect(requested(api, 'PATCH /solves/solve-3')).toBe(3));

      // The API has it without a penalty now, until the last change arrives.
      expect(api.solves[1]).toMatchObject({ penalty: 'NONE' });
      expect(await openTime('50.61+')).toBeInTheDocument();
      releaseLast();
      await waitFor(() => expect(api.solves[1]).toMatchObject({ penalty: 'PLUS_TWO' }));
      expect(await openTime('50.61+')).toBeInTheDocument();
    });

    it('moves the personal best to the next fastest solve', async () => {
      stubHistory();
      renderStatistics(`${HISTORY}/solve-3`);
      await openTime('48.61');
      await waitFor(() => expect(times('12 November')[1]).toBe('48.61PB'));
      expect(details().getByRole('button', { name: 'Share' })).toBeInTheDocument();

      await userEvent.click(details().getByRole('button', { name: 'DNF' }));

      await waitFor(() => expect(times('12 November')).toEqual(['50.00PB', 'DNF']));
      expect(details().queryByText('Personal best')).not.toBeInTheDocument();
      expect(details().queryByRole('button', { name: 'Share' })).not.toBeInTheDocument();
    });

    it('cannot be changed when the solve was deleted meanwhile', async () => {
      const api = stubHistory();
      renderStatistics(`${HISTORY}/solve-3`);
      await openTime('48.61');
      api.solves = api.solves.filter(({ id }) => id !== 'solve-3');

      await userEvent.click(details().getByRole('button', { name: '+2' }));

      expect(await screen.findByText('This solve does not exist')).toBeInTheDocument();
      expect(times('12 November')).toEqual(['50.00PB']);
    });
  });

  describe('deleting', () => {
    async function ask() {
      await userEvent.click(await details().findByRole('button', { name: 'Delete' }));
      return within(await screen.findByRole('dialog', { name: 'Delete this solve?' }));
    }
    const confirm = async (question: Awaited<ReturnType<typeof ask>>) =>
      userEvent.click(question.getByRole('button', { name: 'Delete solve' }));

    it('asks first', async () => {
      const api = stubHistory();
      renderStatistics(`${HISTORY}/solve-3`);
      await openTime('48.61');

      const question = await ask();
      expect(
        question.getByText(/^48\.61, Session 1, on 12 November\. Your averages/),
      ).toBeInTheDocument();
      expect(question.getByRole('button', { name: 'Keep it' })).toHaveFocus();
      await userEvent.click(question.getByRole('button', { name: 'Keep it' }));

      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
      expect(api.solves).toHaveLength(4);
    });

    it('opens the next solve and can be undone', async () => {
      const api = stubHistory();
      const { address } = renderStatistics(`${HISTORY}/solve-3`);
      await openTime('48.61');
      const asked = requested(api, 'GET /solves/solve-3');

      await confirm(await ask());

      expect(await screen.findByText('Solve deleted')).toBeInTheDocument();
      expect(await openTime('1:04.45+')).toBeInTheDocument();
      expect(address()).toBe(`${HISTORY}/solve-2`);
      expect(times('12 November')).toEqual(['50.00PB']);
      // It is known to be gone, so it is not looked up again.
      expect(requested(api, 'GET /solves/solve-3')).toBe(asked);

      await userEvent.click(screen.getByRole('button', { name: 'Undo' }));
      await waitFor(() => expect(times('12 November')).toHaveLength(2));
    });

    it('ends in the empty page after the last solve', async () => {
      const api = stubSolvingApi([session('main', 'Session 1')]);
      api.solves = [storedSolve('solve-1', 'main')];
      renderStatistics(HISTORY);
      await openTime('12.34');

      await confirm(await ask());

      expect(await screen.findByRole('heading', { name: 'No solves yet' })).toBeInTheDocument();
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    });

    it('keeps the solve and says so when it fails', async () => {
      const api = stubHistory();
      api.failures['DELETE /solves/solve-3'] = 'network-error';
      renderStatistics(`${HISTORY}/solve-3`);
      await openTime('48.61');

      const question = await ask();
      await confirm(question);

      expect(
        await question.findByText('The solve could not be deleted. Try again.'),
      ).toBeInTheDocument();
      expect(api.solves).toHaveLength(4);
    });

    it('counts a solve that was deleted meanwhile as deleted', async () => {
      const api = stubHistory();
      renderStatistics(`${HISTORY}/solve-3`);
      await openTime('48.61');
      const question = await ask();
      api.solves = api.solves.filter(({ id }) => id !== 'solve-3');

      await confirm(question);

      expect(await screen.findByText('Solve deleted')).toBeInTheDocument();
    });

    it('does not bring the solve back with the next save', async () => {
      const api = stubHistory();
      // Its save reached the server, but the answer was lost.
      addUnsavedSolve({ ...storedSolve('solve-3', 'main'), user_id: testUser.id });
      renderStatistics(`${HISTORY}/solve-3`);
      await openTime('48.61');

      await confirm(await ask());
      await screen.findByText('Solve deleted');

      expect(useUnsavedSolves.getState().solves).toEqual([]);
      expect(api.solves).toHaveLength(3);
    });
  });

  describe('on a phone', () => {
    beforeEach(() => stubPhone());

    it('gives a solve a page of its own, one step from the list', async () => {
      stubHistory();
      const { router, address } = renderStatistics(HISTORY);
      const link = await row('48');
      expect(link).not.toHaveAttribute('aria-current');
      expect(screen.queryByRole('region', { name: 'Open solve' })).not.toBeInTheDocument();

      await userEvent.click(link);

      expect(await screen.findByRole('heading', { level: 1 })).toHaveTextContent('48.61');
      expect(router.state.historyAction).toBe('PUSH');
      expect(screen.queryByRole('navigation', { name: 'Statistics' })).not.toBeInTheDocument();

      await userEvent.click(screen.getByRole('button', { name: 'Delete' }));
      await userEvent.click(await screen.findByRole('button', { name: 'Delete solve' }));

      await waitFor(() => expect(address()).toBe(HISTORY));
      await waitFor(() => expect(times('12 November')).toEqual(['50.00PB']));

      await act(() => router.navigate(1));
      expect(
        await screen.findByRole('heading', { name: 'This solve does not exist' }),
      ).toBeInTheDocument();
    });

    it('stays where the user goes while a solve is deleted', async () => {
      const api = stubHistory();
      const release = api.hold('DELETE /solves/solve-3');
      const { router, address } = renderStatistics('/timer');
      await act(() => router.navigate(HISTORY));
      await userEvent.click(await row('48'));
      await userEvent.click(await screen.findByRole('button', { name: 'Delete' }));
      await userEvent.click(await screen.findByRole('button', { name: 'Delete solve' }));

      await act(() => router.navigate(-1));
      release();

      expect(await screen.findByText('Solve deleted')).toBeInTheDocument();
      await waitFor(() => expect(times('12 November')).toEqual(['50.00PB']));
      expect(address()).toBe(HISTORY);
    });

    it('does not load the averages, which only a large screen shows', async () => {
      const api = stubHistory();
      renderStatistics(`${HISTORY}/solve-3`);

      expect(await screen.findByRole('heading', { level: 1 })).toHaveTextContent('48.61');
      await waitFor(() => expect(requested(api, 'GET /statistics/overview')).toBe(1));
      expect(requested(api, 'GET /statistics/times')).toBe(0);
    });
  });
});
