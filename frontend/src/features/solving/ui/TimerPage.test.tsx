import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { setAuthState } from '@/features/identity/test/fixtures';

import { useUnsavedSolves } from '../model/unsavedSolves';
import {
  holdSpace,
  releaseSpace,
  renderTimer,
  resetSolvingStores,
  session,
  storedSolve,
  stubSolvingApi,
  timeSolve,
  untilArmed,
} from '../test/fixtures';

// jsdom has no web workers, so the scrambles are made up here.
const { generateScramble } = vi.hoisted(() => ({ generateScramble: vi.fn() }));
vi.mock('../lib/generateScramble', () => ({ generateScramble }));

const SCRAMBLES = ["R U R'", "F2 D L'", 'B2 U2 R', "L' D2 F"];

const time = () => screen.getByRole('timer').textContent;
const running = () => screen.queryByRole('button', { name: 'Stop solve' }) !== null;
/** Whether the clock covers the page. */
const alone = () => !['ready', 'pressed'].includes(screen.getByRole('timer').dataset.phase!);
const stage = () => screen.getByRole('region', { name: 'Solve timer' });
const moves = () =>
  screen.getByRole('heading', { name: 'Scramble' }).nextElementSibling?.textContent?.trim();
const untilScramble = (scramble = "R U R'") => waitFor(() => expect(moves()).toBe(scramble));

/** The cells of a table's rows, without the titles. */
const rowsOf = (table: string) => {
  const found = screen.queryByRole('table', { name: table });
  if (!found) return [];
  return within(found)
    .getAllByRole('row')
    .slice(1)
    .map((row) => [...row.children].map((cell) => cell.textContent));
};
/** Like "2 9.87": the number and the time of each listed solve. */
const solves = () => rowsOf('Last solves').map(([number, result]) => `${number} ${result}`);
/** What the table shows for a metric: now and best. */
const average = (metric: string) =>
  rowsOf('Averages')
    .find(([label]) => label === metric)
    ?.slice(1);

/** Older solves of a session, given newest first. */
const older = (times: number[], sessionId = 'session-1', day = '2026-12-01') =>
  times.map((duration_ms, index) =>
    storedSolve(`${sessionId}-${String(index).padStart(4, '0')}`, sessionId, {
      duration_ms,
      solved_at: new Date(Date.parse(`${day}T12:00:00Z`) - index * 60_000).toISOString(),
    }),
  );

/** Everything is saved. */
const saved = () => waitFor(() => expect(useUnsavedSolves.getState().solves).toEqual([]));

describe('TimerPage', () => {
  beforeEach(() => {
    resetSolvingStores();
    setAuthState('anonymous');
    generateScramble.mockReset();
    let count = 0;
    generateScramble.mockImplementation(async () => SCRAMBLES[count++ % SCRAMBLES.length]);
  });

  afterEach(() => vi.unstubAllGlobals());

  describe('timing', () => {
    it('starts when the spacebar is released after being held, and stops on the next press', async () => {
      renderTimer();
      await untilScramble();
      expect(time()).toBe('0.00');
      expect(alone()).toBe(false);

      // Only the clock is left from the moment it is held.
      holdSpace(5_000);
      expect(alone()).toBe(true);
      expect(running()).toBe(false);
      await untilArmed();
      releaseSpace(6_000);

      expect(running()).toBe(true);
      expect(alone()).toBe(true);

      await act(async () => void holdSpace(18_459));
      releaseSpace(18_500);

      expect(time()).toBe('12.45');
      expect(running()).toBe(false);
      expect(alone()).toBe(false);
      expect(moves()).toBe("F2 D L'");
      expect(screen.getByText('Stopped at 12.45 s')).toBeInTheDocument();
    });

    it('begins with the scramble of the link that led here, and forgets it', async () => {
      const { router } = renderTimer({ pathname: '/timer', state: { scramble: "L F' U2" } });
      expect(moves()).toBe("L F' U2");
      await waitFor(() => expect(router.state.location.state).toBeNull());

      await timeSolve(12_000);
      await untilScramble();
    });

    describe('with another cube', () => {
      const BIG = 'Rw U Fw2';
      const scrambled = (puzzle: string) =>
        generateScramble.mock.calls.filter(([asked]) => asked === puzzle).length;

      beforeEach(() => {
        setAuthState('authenticated');
        generateScramble.mockImplementation(async (puzzle: string) =>
          puzzle === 'CUBE_4' ? BIG : "R U R'",
        );
      });

      it('scrambles the cube of the session, and compares its times with no other', async () => {
        const api = stubSolvingApi([
          session('big', 'Big', 'CUBE_4'),
          session('session-1', 'Session 1'),
        ]);
        api.solves = older([9_000]);
        api.goals = new Map([['SINGLE', 8_000]]);
        renderTimer();
        await untilScramble(BIG);

        await timeSolve(61_000);
        await saved();

        // Not that it is slower than the 9.00 with the 3×3×3.
        expect(
          await screen.findByText('Four more solves for your first average of 5.'),
        ).toBeInTheDocument();
        expect(api.solves[0]).toMatchObject({ session_id: 'big', scramble: BIG });
        await waitFor(() => expect(solves()).toEqual(['1 PB1:01.00']));
      });

      it('keeps the scramble of each cube while the user goes from one to the other', async () => {
        stubSolvingApi([session('session-1', 'Session 1'), session('big', 'Big', 'CUBE_4')]);
        renderTimer();
        await untilScramble();
        const user = userEvent.setup();
        const choose = async (from: string, to: RegExp) => {
          await user.click(await screen.findByRole('button', { name: from }));
          await user.click(screen.getByRole('button', { name: to }));
        };

        await choose('Session 1', /^Big/);
        await untilScramble(BIG);
        await choose('Big 4×4×4', /^Session 1/);
        await untilScramble();

        // The one on the screen and the one after it.
        expect([scrambled('CUBE_3'), scrambled('CUBE_4')]).toEqual([2, 2]);
      });

      it('goes to a session for the 3×3×3 with the scramble of a link', async () => {
        stubSolvingApi([session('big', 'Big', 'CUBE_4'), session('session-1', 'Session 1')]);
        renderTimer({ pathname: '/timer', state: { scramble: "L F' U2" } });

        await untilScramble("L F' U2");
        expect(await screen.findByRole('button', { name: 'Session 1' })).toBeInTheDocument();

        // Only once: afterwards the user can choose again.
        const user = userEvent.setup();
        await user.click(screen.getByRole('button', { name: 'Session 1' }));
        await user.click(screen.getByRole('button', { name: /^Big/ }));
        await untilScramble(BIG);
      });
    });

    it('does not start when the spacebar is released too early', async () => {
      renderTimer();
      await untilScramble();

      holdSpace(0);
      releaseSpace(100);

      expect(running()).toBe(false);
      expect(alone()).toBe(false);
    });

    it('forgets the hold when the window loses the focus', async () => {
      renderTimer();
      await untilScramble();

      holdSpace(0);
      await untilArmed();
      fireEvent.blur(window);
      releaseSpace(1_000);

      expect(running()).toBe(false);
    });

    it('does not scroll the page with the spacebar', async () => {
      renderTimer();
      await untilScramble();

      expect(holdSpace(0).defaultPrevented).toBe(true);
      expect(releaseSpace(1).defaultPrevented).toBe(true);
    });

    it('stops on any key, but leaves keyboard shortcuts alone', async () => {
      renderTimer();
      await untilScramble();
      holdSpace();
      await untilArmed();
      releaseSpace();

      fireEvent.keyDown(document.body, { key: 'r', ctrlKey: true });
      expect(running()).toBe(true);

      await act(async () => void fireEvent.keyDown(document.body, { key: 'Enter' }));
      expect(running()).toBe(false);
    });

    it('is held and stopped by touch', async () => {
      renderTimer();
      await untilScramble();
      const touch = { pointerType: 'touch', isPrimary: true, bubbles: true };

      fireEvent(screen.getByRole('timer'), new PointerEvent('pointerdown', touch));
      await untilArmed();
      fireEvent(screen.getByRole('timer'), new PointerEvent('pointerup', touch));
      expect(running()).toBe(true);

      await act(async () => void fireEvent(document.body, new PointerEvent('pointerdown', touch)));
      expect(running()).toBe(false);
      // Lifting the finger must not click what is now under it.
      const lift = new TouchEvent('touchend', { bubbles: true, cancelable: true });
      fireEvent(document.body, lift);
      expect(lift.defaultPrevented).toBe(true);
    });

    it('lets the scramble be touched without starting the timer', async () => {
      renderTimer();
      await untilScramble();

      fireEvent(
        screen.getByText('U'),
        new PointerEvent('pointerdown', { pointerType: 'touch', isPrimary: true, bubbles: true }),
      );

      expect(alone()).toBe(false);
    });

    it('can be used with buttons alone', async () => {
      const user = userEvent.setup();
      renderTimer();
      const start = await screen.findByRole('button', { name: 'Start solve' });

      start.focus();
      await user.keyboard('{Enter}');
      expect(screen.getByRole('button', { name: 'Stop solve' })).toHaveFocus();
      await user.keyboard('{Enter}');

      expect(running()).toBe(false);
      expect(solves()).toHaveLength(1);
    });

    it('begins the next solve at zero as soon as it is held', async () => {
      renderTimer();
      await untilScramble();
      await timeSolve(12_450);
      expect(time()).toBe('12.45');

      holdSpace();
      expect(time()).toBe('0.00');

      // Let go too early, the last solve is back.
      releaseSpace();
      expect(time()).toBe('12.45');
    });

    it('stops on a click anywhere, which does nothing else', async () => {
      const { router } = renderTimer();
      await untilScramble();
      holdSpace();
      await untilArmed();
      releaseSpace();

      await userEvent.click(document.body);
      expect(running()).toBe(false);
      expect(solves()).toHaveLength(1);
      expect(router.state.location.pathname).toBe('/timer');
    });

    it('is not started again by the press on Stop solve', async () => {
      renderTimer();
      await untilScramble();
      holdSpace();
      await untilArmed();
      releaseSpace();

      // As assistive technology may do: a pointer press and a click.
      await userEvent.click(screen.getByRole('button', { name: 'Stop solve' }));

      expect(running()).toBe(false);
      expect(solves()).toHaveLength(1);
    });

    it('takes the focus from a clicked button, which would get an outline', async () => {
      renderTimer();
      await timeSolve(9_000);
      const penalty = screen.getByRole('button', { name: '+2' });
      await userEvent.click(penalty);
      expect(penalty).toHaveFocus();

      await userEvent.keyboard('[Space>]');

      expect(alone()).toBe(true);
      expect(penalty).not.toHaveFocus();
    });

    it('is held although the link that led here still has the focus', async () => {
      // Clicked before the timer was there, like the one in the sidebar.
      const link = document.createElement('a');
      link.href = '/timer';
      document.body.append(link);
      try {
        link.focus();
        renderTimer();
        await untilScramble();

        expect(holdSpace(0).defaultPrevented).toBe(true);

        expect(alone()).toBe(true);
        expect(link).not.toHaveFocus();
      } finally {
        link.remove();
      }
    });

    it('leaves the spacebar to a button reached with the keyboard', async () => {
      renderTimer();
      const start = await screen.findByRole('button', { name: 'Start solve' });
      start.focus();

      expect(holdSpace(0).defaultPrevented).toBe(false);

      expect(alone()).toBe(false);
      expect(start).toHaveFocus();
    });

    it('starts with the button again after a click has stopped it', async () => {
      renderTimer();
      await userEvent.click(await screen.findByRole('button', { name: 'Start solve' }));
      await userEvent.click(document.body);
      expect(running()).toBe(false);

      screen.getByRole('button', { name: 'Start solve' }).focus();
      await userEvent.keyboard('{Enter}');

      expect(running()).toBe(true);
    });

    it('starts on a click on Start solve', async () => {
      renderTimer();

      await userEvent.click(await screen.findByRole('button', { name: 'Start solve' }));

      expect(running()).toBe(true);
    });
  });

  describe('scrambles', () => {
    it('shows that the first one is prepared', () => {
      generateScramble.mockReturnValue(new Promise(() => {}));
      renderTimer();

      expect(screen.getByText('Preparing the scramble')).toBeInTheDocument();
      expect(time()).toBe('0.00');
      holdSpace();
      expect(alone()).toBe(false);
    });

    it('shows another one on request', async () => {
      renderTimer();
      await untilScramble();

      await userEvent.click(screen.getByRole('button', { name: 'Next scramble' }));

      await untilScramble("F2 D L'");
    });

    it('can be prepared again when the first one fails', async () => {
      generateScramble.mockRejectedValueOnce(new Error('No worker'));
      renderTimer();

      expect(await screen.findByText(/could not be prepared/)).toBeInTheDocument();
      await userEvent.click(screen.getByRole('button', { name: 'Try again' }));

      await untilScramble();
    });

    it('keeps the result when the next one fails, and waits for a new one', async () => {
      renderTimer();
      await untilScramble();
      generateScramble.mockRejectedValue(new Error('No worker'));
      await timeSolve(9_870);
      // The one prepared in advance.
      await untilScramble("F2 D L'");
      await timeSolve(8_760);

      expect(await screen.findByText(/could not be prepared/)).toBeInTheDocument();
      expect(time()).toBe('8.76');
      holdSpace();
      expect(alone()).toBe(false);

      generateScramble.mockResolvedValue('B2 U2');
      await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
      await untilScramble('B2 U2');
    });

    it('offers a reload when none can be generated after a given one', async () => {
      generateScramble.mockRejectedValue(new Error('No worker'));
      renderTimer({ pathname: '/timer', state: { scramble: "R U R'" } });
      await timeSolve(9_870);
      await userEvent.click(await screen.findByRole('button', { name: 'Try again' }));

      expect(await screen.findByRole('button', { name: 'Load the page again' })).toBeVisible();
    });
  });

  describe('after a solve', () => {
    it('counts what is missing for the first average, and then shows it', async () => {
      renderTimer();
      await timeSolve(12_000);
      expect(screen.getByText('Four more solves for your first average of 5.')).toBeInTheDocument();
      for (const duration of [13_000, 14_000, 13_000]) await timeSolve(duration);

      await timeSolve(15_000);

      expect(screen.getByText('First average of 5: 13.33.')).toBeInTheDocument();
    });

    it('says when a goal is reached, and only once', async () => {
      setAuthState('authenticated');
      const api = stubSolvingApi();
      api.solves = older([30_000]);
      api.goals.set('SINGLE', 25_000);
      renderTimer();
      await waitFor(() => expect(solves()).toEqual(['1 PB30.00']));

      await timeSolve(24_000);
      expect(screen.getByText('You reached your goal: single under 25.00.')).toBeInTheDocument();
      await saved();

      await timeSolve(23_000);
      expect(screen.getByText('Your new personal best.')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Share' })).toBeInTheDocument();
    });

    it('celebrates a personal best of any session', async () => {
      setAuthState('authenticated');
      const api = stubSolvingApi([
        session('session-2', 'Session 2'),
        session('session-1', 'Session 1'),
      ]);
      api.solves = [...older([70_000], 'session-2'), ...older([61_140], 'session-1', '2026-11-01')];
      renderTimer();
      await waitFor(() => expect(solves()).toEqual(['1 1:10.00']));

      await timeSolve(65_000);
      expect(screen.queryByText(/The old best/)).not.toBeInTheDocument();

      await timeSolve(58_410);
      expect(screen.getByText('Your first solve under a minute.')).toHaveTextContent(
        'Your first solve under a minute. The old best was 1:01.14.',
      );
      expect(solves()[0]).toBe('3 PB58.41');
      await saved();

      // It says so until the penalty makes it slower.
      expect(screen.getByText(/The old best/)).toBeInTheDocument();
      await userEvent.click(screen.getByRole('button', { name: 'DNF' }));
      expect(screen.queryByText(/The old best/)).not.toBeInTheDocument();
    });

    it('deletes the solve and brings it back on request', async () => {
      setAuthState('authenticated');
      const api = stubSolvingApi();
      api.solves = older([20_000]);
      renderTimer();
      await waitFor(() => expect(solves()).toEqual(['1 PB20.00']));
      await timeSolve(12_340);
      await saved();
      const [solve] = api.solves;

      await userEvent.click(within(stage()).getByRole('button', { name: 'Delete' }));

      expect(await screen.findByText('Solve deleted')).toBeInTheDocument();
      expect(time()).toBe('0.00');
      expect(api.solves).toHaveLength(1);
      await waitFor(() => expect(solves()).toEqual(['1 PB20.00']));

      await userEvent.click(screen.getByRole('button', { name: 'Undo' }));

      await waitFor(() => expect(solves()).toEqual(['2 PB12.34', '1 20.00']));
      expect(api.solves).toHaveLength(2);
      expect(api.solves[0]).toMatchObject({ id: solve?.id, solved_at: solve?.solved_at });
      expect(time()).toBe('12.34');
    });

    it('leaves the penalty alone while the solve is deleted', async () => {
      setAuthState('authenticated');
      const api = stubSolvingApi();
      renderTimer();
      await screen.findByRole('button', { name: 'Session 1' });
      await timeSolve(12_340);
      await saved();
      api.failures[`DELETE /solves/${api.solves[0]?.id}`] = 'pending';

      await userEvent.click(within(stage()).getByRole('button', { name: 'Delete' }));

      expect(screen.getByRole('button', { name: '+2' })).toBeDisabled();
      expect(screen.getByRole('button', { name: 'DNF' })).toBeDisabled();
    });

    it('leaves the clock to a solve that ended before Undo', async () => {
      setAuthState('authenticated');
      const api = stubSolvingApi();
      renderTimer();
      await screen.findByRole('button', { name: 'Session 1' });
      await timeSolve(12_340);
      await saved();
      await userEvent.click(within(stage()).getByRole('button', { name: 'Delete' }));
      await screen.findByText('Solve deleted');
      await timeSolve(15_000);

      await userEvent.click(screen.getByRole('button', { name: 'Undo' }));

      await waitFor(() => expect(api.solves).toHaveLength(2));
      expect(time()).toBe('15.00');
      await waitFor(() => expect(solves()).toEqual(['2 15.00', '1 PB12.34']));
    });

    it('keeps the solve when it cannot be deleted', async () => {
      setAuthState('authenticated');
      const api = stubSolvingApi();
      renderTimer();
      await screen.findByRole('button', { name: 'Session 1' });
      await timeSolve(12_340);
      await saved();
      api.failures[`DELETE /solves/${api.solves[0]?.id}`] = 'network-error';

      await userEvent.click(within(stage()).getByRole('button', { name: 'Delete' }));

      expect(await screen.findByText('The solve could not be deleted')).toBeInTheDocument();
      expect(time()).toBe('12.34');
      expect(solves()).toEqual(['1 PB12.34']);
    });
  });

  describe('for a visitor', () => {
    it('keeps the solves of this visit without calling the API', async () => {
      const api = stubSolvingApi();
      const view = renderTimer();
      expect(await screen.findByText('Your solves are listed here.')).toBeInTheDocument();
      expect(screen.getByText('0 solves')).toBeInTheDocument();

      await timeSolve(12_340);
      await timeSolve(9_870);

      expect(solves()).toEqual(['2 9.87', '1 12.34']);
      expect(screen.getByText('2 solves')).toBeInTheDocument();
      expect(screen.getByText('These times are not saved')).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /^Session/ })).not.toBeInTheDocument();
      expect(api.requests).toEqual([]);

      // Back from another page.
      view.unmount();
      renderTimer();
      await screen.findByRole('timer');
      expect(solves()).toEqual(['2 9.87', '1 12.34']);
    });

    it('changes the penalty of the last solve and keeps its time', async () => {
      renderTimer();
      await timeSolve(12_340);

      await userEvent.click(screen.getByRole('button', { name: '+2' }));
      expect(time()).toBe('14.34+');
      await userEvent.click(screen.getByRole('button', { name: 'DNF' }));
      expect(time()).toBe('DNF');
      expect(screen.getByRole('button', { name: '+2' })).toHaveAttribute('aria-pressed', 'false');
      await userEvent.click(screen.getByRole('button', { name: 'DNF' }));

      expect(time()).toBe('12.34');
      expect(solves()).toEqual(['1 12.34']);
    });

    it('calculates the averages of the solves on the page', async () => {
      const api = stubSolvingApi();
      renderTimer();
      await timeSolve(12_000);
      await timeSolve(10_000);
      await timeSolve(14_000);

      expect(average('Single')).toEqual(['14.00', '10.00']);
      expect(average('Mo3')).toEqual(['12.00', '12.00']);
      expect(average('Ao5')).toEqual(['–Too few solves', '–Too few solves']);
      // A short visit does not get that far.
      expect(average('Ao12')).toBeUndefined();

      await userEvent.click(screen.getByRole('button', { name: 'DNF' }));

      expect(average('Single')).toEqual(['DNF', '10.00']);
      expect(average('Mo3')).toEqual(['DNF', 'DNF']);
      expect(api.requests).toEqual([]);
    });

    it('brings a deleted solve back to its place', async () => {
      renderTimer();
      await timeSolve(12_000);
      await userEvent.click(within(stage()).getByRole('button', { name: 'Delete' }));
      expect(solves()).toEqual([]);
      await timeSolve(10_000);

      await userEvent.click(screen.getByRole('button', { name: 'Undo' }));

      expect(solves()).toEqual(['2 10.00', '1 12.00']);
    });

    it('lists the last five solves, and all on request', async () => {
      renderTimer();
      for (const duration of [11_000, 12_000, 13_000, 14_000, 15_000]) await timeSolve(duration);
      expect(screen.queryByRole('button', { name: /^All/ })).not.toBeInTheDocument();
      await timeSolve(16_000);
      expect(solves()).toHaveLength(5);
      expect(solves()[0]).toBe('6 16.00');
      // The first one is not listed, but counts.
      expect(rowsOf('Last solves')[1]).toEqual(['5', '15.00', '13.00']);

      await userEvent.click(screen.getByRole('button', { name: 'All 6 solves' }));
      expect(solves()).toHaveLength(6);

      await userEvent.click(screen.getByRole('button', { name: 'Only the last solves' }));
      expect(solves()).toHaveLength(5);
    });

    it.each([
      ['Sign in', '/login'],
      ['Create account', '/register'],
    ])('leads with %s to an account and back', async (name, path) => {
      const { router } = renderTimer();

      await userEvent.click(await screen.findByRole('link', { name }));

      expect(router.state.location.pathname).toBe(path);
      expect(router.state.location.state).toEqual({ from: '/timer' });
    });

    it('does not take the solves into an account', async () => {
      const api = stubSolvingApi();
      renderTimer();
      await timeSolve(12_340);

      act(() => setAuthState('authenticated'));
      expect(await screen.findByRole('button', { name: 'Session 1' })).toBeInTheDocument();
      act(() => setAuthState('anonymous'));
      await screen.findByText('These times are not saved');

      expect(solves()).toEqual([]);
      expect(api.solves).toEqual([]);
    });
  });

  it('leads members to the timer settings', async () => {
    setAuthState('authenticated');
    stubSolvingApi();
    renderTimer();

    expect(await screen.findByRole('link', { name: 'Timer settings' })).toHaveAttribute(
      'href',
      '/settings',
    );
  });

  it('has no link to the settings for visitors, who have none', async () => {
    renderTimer();
    await untilScramble();

    expect(screen.queryByRole('link', { name: 'Timer settings' })).not.toBeInTheDocument();
  });

  describe('for a signed-in user', () => {
    beforeEach(() => setAuthState('authenticated'));

    const untilSession = (name = 'Session 1') => screen.findByRole('button', { name });

    it('saves each solve in the session, with its scramble and exact time', async () => {
      const api = stubSolvingApi();
      renderTimer();
      await untilSession();

      await timeSolve(12_349);

      await saved();
      expect(api.solves).toMatchObject([
        { session_id: 'session-1', duration_ms: 12_349, penalty: 'NONE', scramble: "R U R'" },
      ]);
      await waitFor(() => expect(solves()).toEqual(['1 PB12.34']));
      expect(screen.getByText('1 solve')).toBeInTheDocument();
    });

    it('keeps the averages and the PB in step with the solves', async () => {
      const api = stubSolvingApi();
      api.solves = older([11_000, 10_000]);
      renderTimer();
      await waitFor(() => expect(solves()).toEqual(['2 11.00', '1 PB10.00']));

      await timeSolve(9_000);
      expect(average('Single')).toEqual(['9.00', '9.00']);
      expect(average('Mo3')).toEqual(['10.00', '10.00']);
      expect(solves()).toEqual(['3 PB9.00', '2 11.00', '1 10.00']);
      await saved();

      await userEvent.click(within(stage()).getByRole('button', { name: 'DNF' }));

      await waitFor(() => expect(solves()).toEqual(['3 DNF', '2 11.00', '1 PB10.00']));
      expect(average('Single')).toEqual(['DNF', '10.00']);
      expect(average('Mo3')).toEqual(['DNF', 'DNF']);
    });

    it('shows the average of 5 at each solve', async () => {
      const api = stubSolvingApi();
      api.solves = older([10_000, 11_000, 12_000, 13_000, 14_000, 15_000]);
      renderTimer();

      await waitFor(() => expect(solves()).toHaveLength(5));
      // The sixth one is not listed, but counts.
      expect(rowsOf('Last solves').map((cells) => cells[2])).toEqual([
        '12.00',
        '13.00',
        ...Array<string>(3).fill('–Too few solves'),
      ]);
    });

    it.each([
      [3, ['3 10.00', '2 11.00', '1 12.00']],
      [5, ['5 10.00', '4 11.00', '3 12.00', '2 13.00', '1 14.00']],
      [7, ['7 10.00', '6 11.00', '5 12.00', '4 13.00', '3 14.00']],
    ])('lists the last five of %i solves, or all if there are fewer', async (count, listed) => {
      const api = stubSolvingApi();
      api.solves = older(Array.from({ length: count }, (_, index) => 10_000 + index * 1_000));
      renderTimer();

      await waitFor(() => expect(solves().map((solve) => solve.replace('PB', ''))).toEqual(listed));
      expect(screen.getByRole('link', { name: `All ${count} solves` })).toBeInTheDocument();
    });

    it('puts a new solve at the top in place of the oldest of the five', async () => {
      const api = stubSolvingApi();
      api.solves = older([10_000, 11_000, 12_000, 13_000, 14_000]);
      renderTimer();
      await waitFor(() => expect(solves()).toHaveLength(5));

      await timeSolve(16_000);

      expect(solves()).toEqual(['6 16.00', '5 PB10.00', '4 11.00', '3 12.00', '2 13.00']);
    });

    it('shows the averages in the precision the user wants', async () => {
      const api = stubSolvingApi();
      api.settings = { ...api.settings, time_precision: 'MILLISECONDS' };
      api.solves = older([12_459, 12_459, 12_459]);
      renderTimer();

      await waitFor(() => expect(average('Mo3')).toEqual(['12.459', '12.459']));
    });

    it('asks the API for what a long session has besides the loaded solves', async () => {
      const api = stubSolvingApi();
      // The three fastest are the oldest, which are not loaded.
      api.solves = older([...Array<number>(120).fill(20_000), 10_000, 10_000, 10_000]);
      api.failures['POST /solves'] = 'network-error';
      renderTimer();

      await waitFor(() => expect(average('Mo3')).toEqual(['20.00', '10.00']));
      // The three are among the five fastest that it leaves out.
      expect(average('Ao100')).toEqual(['20.00', '20.00']);

      await timeSolve(8_000);
      expect(average('Single')).toEqual(['8.00', '8.00']);
      expect(average('Mo3')).toEqual(['16.00', '10.00']);
    });

    it('says when the averages of a long session could not be loaded', async () => {
      const api = stubSolvingApi();
      api.solves = older(Array<number>(120).fill(20_000));
      api.failures['GET /statistics/times'] = { status: 500 };
      renderTimer();

      expect(await screen.findByText('Some averages could not be loaded')).toBeInTheDocument();
      // The current ones are known, and nothing is made up for the best.
      expect(average('Mo3')).toEqual(['20.00', '']);

      delete api.failures['GET /statistics/times'];
      await userEvent.click(screen.getByRole('button', { name: 'Try again' }));

      await waitFor(() => expect(average('Mo3')).toEqual(['20.00', '20.00']));
      expect(screen.queryByText('Some averages could not be loaded')).not.toBeInTheDocument();
    });

    it('shows the averages of the session that is chosen, but the PB of all', async () => {
      const api = stubSolvingApi([
        session('session-2', 'Session 2'),
        session('session-1', 'Session 1'),
      ]);
      api.solves = [
        ...older([12_000, 12_000, 12_000], 'session-2'),
        ...older([9_000, 9_500, 10_000], 'session-1', '2026-11-01'),
      ];
      renderTimer();
      await waitFor(() => expect(average('Mo3')).toEqual(['12.00', '12.00']));
      expect(solves().join()).not.toContain('PB');

      await userEvent.click(await untilSession('Session 2'));
      await userEvent.click(screen.getByRole('button', { name: 'Session 1 3 solves' }));

      await waitFor(() => expect(average('Mo3')).toEqual(['9.50', '9.50']));
      expect(solves()).toEqual(['3 PB9.00', '2 9.50', '1 10.00']);
    });

    it('leads to every solve of the session', async () => {
      stubSolvingApi();
      const { router } = renderTimer();
      await untilSession();
      expect(screen.queryByRole('link', { name: /solve/ })).not.toBeInTheDocument();
      await timeSolve(12_340);
      expect(screen.getByRole('link', { name: 'See this solve' })).toBeInTheDocument();
      await timeSolve(13_340);
      await saved();

      await userEvent.click(screen.getByRole('link', { name: 'All 2 solves' }));

      expect(router.state.location).toMatchObject({
        pathname: '/statistics/history',
        search: '?session=session-1',
      });
    });

    it('says that a solve could not be saved, and saves it on request', async () => {
      const api = stubSolvingApi();
      api.solves = older([11_000, 10_000]);
      api.failures['POST /solves'] = 'network-error';
      renderTimer();
      await waitFor(() => expect(solves()).toHaveLength(2));

      await timeSolve(9_000);

      expect(await screen.findByText('This solve is not saved yet.')).toBeInTheDocument();
      expect(time()).toBe('9.00');
      expect(solves()[0]).toBe('3 Not saved 9.00');
      expect(average('Mo3')).toEqual(['10.00', '10.00']);
      // Only the API has the details of a solve.
      const listed = within(screen.getByRole('table', { name: 'Last solves' }));
      expect(listed.queryByRole('link', { name: '9.00' })).not.toBeInTheDocument();

      delete api.failures['POST /solves'];
      await userEvent.click(screen.getByRole('button', { name: 'Save again' }));

      await saved();
      await waitFor(() => expect(solves()[0]).toBe('3 PB9.00'));
      expect(screen.queryByText('This solve is not saved yet.')).not.toBeInTheDocument();
      expect(api.solves).toHaveLength(3);
      expect(listed.getByRole('link', { name: '9.00' })).toHaveAttribute(
        'href',
        `/statistics/history/${api.solves[0]?.id}?session=session-1`,
      );
    });

    it('throws a solve away that could not be saved', async () => {
      const api = stubSolvingApi();
      api.failures['POST /solves'] = 'network-error';
      renderTimer();
      await untilSession();
      await timeSolve(12_340);

      await userEvent.click(await screen.findByRole('button', { name: 'Throw away' }));

      expect(time()).toBe('0.00');
      expect(solves()).toEqual([]);
      expect(useUnsavedSolves.getState().solves).toEqual([]);
    });

    it('reports earlier solves that wait, and the next one takes them along', async () => {
      const api = stubSolvingApi();
      api.failures['POST /solves'] = 'network-error';
      renderTimer();
      await untilSession();
      await timeSolve(12_340);
      await screen.findByText('This solve is not saved yet.');
      expect(screen.queryByText('1 solve is not saved yet')).not.toBeInTheDocument();

      await timeSolve(11_340);
      expect(await screen.findByText('1 solve is not saved yet')).toBeInTheDocument();

      delete api.failures['POST /solves'];
      await timeSolve(9_870);
      await waitFor(() => expect(api.solves).toHaveLength(3));
      await waitFor(() =>
        expect(screen.queryByText('1 solve is not saved yet')).not.toBeInTheDocument(),
      );
    });

    it('waits without a connection, and saves when it is back', async () => {
      const api = stubSolvingApi();
      api.failures['POST /solves'] = 'network-error';
      renderTimer();
      await untilSession();
      fireEvent(window, new Event('offline'));
      expect(screen.getByText('You are offline. New solves wait here.')).toBeInTheDocument();
      await timeSolve(12_340);
      await screen.findByText('This solve is not saved yet.');

      delete api.failures['POST /solves'];
      fireEvent(window, new Event('online'));

      await waitFor(() => expect(api.solves).toHaveLength(1));
      await waitFor(() => expect(screen.queryByText(/You are offline/)).not.toBeInTheDocument());
    });

    it('saves what an earlier visit could not', async () => {
      const api = stubSolvingApi();
      api.failures['POST /solves'] = { status: 500 };
      const view = renderTimer();
      await untilSession();
      await timeSolve(12_340);
      await screen.findByText('This solve is not saved yet.');
      view.unmount();

      delete api.failures['POST /solves'];
      renderTimer();

      await waitFor(() => expect(api.solves).toHaveLength(1));
    });

    it('tells a visitor about solves that wait for their account', async () => {
      const api = stubSolvingApi();
      api.failures['POST /solves'] = 'network-error';
      renderTimer();
      await untilSession();
      await timeSolve(12_340);
      await screen.findByText('This solve is not saved yet.');

      act(() => setAuthState('anonymous'));

      expect(await screen.findByText('1 solve from your account waits here.')).toBeInTheDocument();
    });

    it('stores a penalty beside the time, and shows it at once', async () => {
      const api = stubSolvingApi();
      renderTimer();
      await untilSession();
      await timeSolve(12_340);
      await saved();

      await userEvent.click(screen.getByRole('button', { name: '+2' }));

      expect(time()).toBe('14.34+');
      expect(solves()).toEqual(['1 PB14.34+']);
      await saved();
      expect(api.solves).toMatchObject([{ duration_ms: 12_340, penalty: 'PLUS_TWO' }]);
    });

    it('stores the last of several penalties', async () => {
      const api = stubSolvingApi();
      renderTimer();
      await untilSession();
      // Also while the solve itself is still being saved.
      await timeSolve(12_340);

      await userEvent.click(screen.getByRole('button', { name: '+2' }));
      await userEvent.click(screen.getByRole('button', { name: 'DNF' }));
      await userEvent.click(screen.getByRole('button', { name: 'DNF' }));
      await userEvent.click(screen.getByRole('button', { name: '+2' }));

      await saved();
      expect(api.solves).toMatchObject([{ penalty: 'PLUS_TWO' }]);
      expect(time()).toBe('14.34+');
    });

    it('takes a penalty back that could not be stored', async () => {
      const api = stubSolvingApi();
      renderTimer();
      await untilSession();
      await timeSolve(12_340);
      await saved();
      api.failures[`PATCH /solves/${api.solves[0]?.id}`] = 'network-error';

      await userEvent.click(screen.getByRole('button', { name: 'DNF' }));

      expect(await screen.findByText('The penalty could not be changed')).toBeInTheDocument();
      expect(time()).toBe('12.34');
      expect(solves()).toEqual(['1 PB12.34']);
      expect(useUnsavedSolves.getState().solves).toEqual([]);
    });

    it('can still time solves when the earlier ones cannot be loaded', async () => {
      const api = stubSolvingApi();
      api.failures['GET /solve-sessions'] = 'network-error';
      renderTimer();

      expect(await screen.findByText('Your solves could not be loaded.')).toBeInTheDocument();
      await timeSolve(12_340);
      expect(await screen.findByText('This solve is not saved yet.')).toBeInTheDocument();

      delete api.failures['GET /solve-sessions'];
      await userEvent.click(within(stage()).getByRole('button', { name: 'Save again' }));
      await waitFor(() => expect(api.solves).toMatchObject([{ session_id: 'session-1' }]));
    });

    it('starts in the newest session until the user chooses another', async () => {
      const api = stubSolvingApi([session('session-2', 'Evening'), session('session-1', 'First')]);
      renderTimer();

      await userEvent.click(await untilSession('Evening'));
      await userEvent.click(screen.getByRole('button', { name: 'First 0 solves' }));
      expect(await untilSession('First')).toBeInTheDocument();
      await timeSolve(12_340);

      await waitFor(() => expect(api.solves).toMatchObject([{ session_id: 'session-1' }]));
    });
  });
});
