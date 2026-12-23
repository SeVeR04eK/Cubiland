import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { setAuthState } from '@/features/identity/test/fixtures';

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
import styles from './Timer.module.css';

// jsdom has no web workers, so the scrambles are made up here.
const { generateScramble } = vi.hoisted(() => ({ generateScramble: vi.fn() }));
vi.mock('../lib/generateScramble', () => ({ generateScramble }));

const SCRAMBLES = ["R U R'", "F2 D L'", 'B2 U2 R', "L' D2 F"];

const time = () => screen.getByRole('timer').textContent;
const running = () => screen.queryByRole('button', { name: 'Stop solve' }) !== null;
/** Whether the clock covers the page. */
const alone = () => screen.getByRole('timer').classList.contains(String(styles.alone));
const stage = () => screen.getByRole('region', { name: 'Solve timer' });
const tiles = () =>
  within(screen.getByRole('region', { name: 'This session' }))
    .queryAllByRole('listitem')
    .map((item) => item.textContent);

/** The last solve is saved: nothing is said about it any more. */
const saved = () =>
  waitFor(() => {
    expect(within(stage()).getByRole('button', { name: '+2' })).toBeEnabled();
    expect(within(stage()).queryByText(/^Saving|not saved/)).not.toBeInTheDocument();
  });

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
      expect(await screen.findByText("R U R'")).toBeInTheDocument();
      expect(time()).toBe('00.00');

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
      expect(screen.getByText("F2 D L'")).toBeInTheDocument();
      expect(screen.getByText('Stopped at 12.45 s')).toBeInTheDocument();
    });

    it('does not start when the spacebar is released too early', async () => {
      renderTimer();
      await screen.findByText("R U R'");

      holdSpace(0);
      releaseSpace(100);

      expect(running()).toBe(false);
      expect(alone()).toBe(false);
    });

    it('forgets the hold when the window loses the focus', async () => {
      renderTimer();
      await screen.findByText("R U R'");

      holdSpace(0);
      await untilArmed();
      fireEvent.blur(window);
      releaseSpace(1_000);

      expect(running()).toBe(false);
    });

    it('does not scroll the page with the spacebar', async () => {
      renderTimer();
      await screen.findByText("R U R'");

      expect(holdSpace(0).defaultPrevented).toBe(true);
      expect(releaseSpace(1).defaultPrevented).toBe(true);
    });

    it('stops on any key, but leaves keyboard shortcuts alone', async () => {
      renderTimer();
      await screen.findByText("R U R'");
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
      await screen.findByText("R U R'");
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
      const scramble = await screen.findByText("R U R'");

      fireEvent(
        scramble,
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
      expect(tiles()).toHaveLength(1);
    });

    it('stops on a click anywhere, which does nothing else', async () => {
      const { router } = renderTimer();
      await screen.findByText("R U R'");
      holdSpace();
      await untilArmed();
      releaseSpace();

      await userEvent.click(document.body);
      expect(running()).toBe(false);
      expect(tiles()).toHaveLength(1);
      expect(router.state.location.pathname).toBe('/timer');
    });

    it('is not started again by the press on Stop solve', async () => {
      renderTimer();
      await screen.findByText("R U R'");
      holdSpace();
      await untilArmed();
      releaseSpace();

      // As assistive technology may do: a pointer press and a click.
      await userEvent.click(screen.getByRole('button', { name: 'Stop solve' }));

      expect(running()).toBe(false);
      expect(tiles()).toHaveLength(1);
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
        await screen.findByText("R U R'");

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

      expect(screen.getByRole('status')).toHaveTextContent('Preparing the timer…');
    });

    it('can be retried when the first one fails', async () => {
      generateScramble.mockRejectedValueOnce(new Error('No worker'));
      renderTimer();

      expect(await screen.findByText('The timer is unavailable.')).toBeInTheDocument();
      await userEvent.click(screen.getByRole('button', { name: 'Retry' }));

      expect(await screen.findByText("R U R'")).toBeInTheDocument();
    });

    it('keeps the result when the next one fails, and waits for a new one', async () => {
      renderTimer();
      await screen.findByText("R U R'");
      generateScramble.mockRejectedValue(new Error('No worker'));
      await timeSolve(9_870);
      // The one prepared in advance.
      expect(await screen.findByText("F2 D L'")).toBeInTheDocument();
      await timeSolve(8_760);

      expect(
        await screen.findByText('The next scramble could not be generated.'),
      ).toBeInTheDocument();
      expect(time()).toBe('8.76');
      holdSpace();
      expect(alone()).toBe(false);

      generateScramble.mockResolvedValue('B2 U2');
      await userEvent.click(screen.getByRole('button', { name: 'Retry' }));
      expect(await screen.findByText('B2 U2')).toBeInTheDocument();
    });
  });

  describe('for a visitor', () => {
    it('keeps the solves of this visit without calling the API', async () => {
      const api = stubSolvingApi();
      const view = renderTimer();
      expect(await screen.findByText(/Ready to begin a solve/)).toBeInTheDocument();

      await timeSolve(12_340);
      await timeSolve(9_870);

      expect(tiles()).toEqual(['#29.87', '#112.34']);
      expect(screen.getByText(/These times aren't saved/)).toBeInTheDocument();
      expect(screen.queryByRole('link', { name: 'History' })).not.toBeInTheDocument();
      expect(api.requests).toEqual([]);

      // Back from another page.
      view.unmount();
      renderTimer();
      await screen.findByRole('timer');
      expect(tiles()).toEqual(['#29.87', '#112.34']);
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
      expect(tiles()).toEqual(['#112.34']);
    });

    it('leads to the sign-in page and back', async () => {
      const { router } = renderTimer();

      await userEvent.click(await screen.findByRole('link', { name: 'Sign in' }));

      expect(router.state.location.pathname).toBe('/login');
      expect(router.state.location.state).toEqual({ from: '/timer' });
    });

    it('does not take the solves into an account', async () => {
      const api = stubSolvingApi();
      renderTimer();
      await timeSolve(12_340);

      act(() => setAuthState('authenticated'));
      expect(await screen.findByText('Session 1')).toBeInTheDocument();
      act(() => setAuthState('anonymous'));
      await screen.findByText(/These times aren't saved/);

      expect(tiles()).toEqual([]);
      expect(api.solves).toEqual([]);
    });
  });

  describe('for a signed-in user', () => {
    beforeEach(() => setAuthState('authenticated'));

    it('saves each solve in the session, with its scramble and exact time', async () => {
      const api = stubSolvingApi();
      renderTimer();
      expect(await screen.findByText('Session 1')).toBeInTheDocument();

      await timeSolve(12_349);

      await saved();
      expect(api.solves).toMatchObject([
        { session_id: 'session-1', duration_ms: 12_349, penalty: 'NONE', scramble: "R U R'" },
      ]);
      await waitFor(() => expect(tiles()).toEqual(['#112.34']));
      expect(screen.getByRole('heading', { name: /^Session 1/ })).toHaveTextContent(
        'Session 1 · 1 solve',
      );
    });

    it('leads to the solve history and back', async () => {
      const api = stubSolvingApi();
      const { router } = renderTimer();
      await timeSolve(12_340);
      await saved();

      await userEvent.click(screen.getByRole('link', { name: 'History' }));
      expect(router.state.location.pathname).toBe('/timer/history');
      expect(await screen.findByRole('link', { name: /^View details of 12\.34/ })).toHaveAttribute(
        'href',
        `/timer/history/${api.solves[0]?.id}`,
      );

      await userEvent.click(screen.getByRole('link', { name: 'Timer' }));
      expect(await screen.findByRole('timer')).toBeInTheDocument();
    });

    it('shows the last ten solves, newest first and numbered within the session', async () => {
      const api = stubSolvingApi();
      api.solves = Array.from({ length: 12 }, (_, index) =>
        storedSolve(`solve-${12 - index}`, 'session-1', {
          duration_ms: (12 - index) * 1_000,
          solved_at: new Date(Date.UTC(2026, 11, 22, 10, 12 - index)).toISOString(),
        }),
      );
      renderTimer();

      await waitFor(() => expect(tiles()).toHaveLength(10));
      expect(tiles()[0]).toBe('#1212.00');
      expect(tiles()[9]).toBe('#33.00');

      await timeSolve(9_870);
      await waitFor(() => expect(tiles()[0]).toBe('#139.87'));
      expect(tiles()[9]).toBe('#44.00');
    });

    it('keeps a solve that could not be saved, and saves it on request', async () => {
      const api = stubSolvingApi();
      api.failures['POST /solves'] = 'network-error';
      renderTimer();
      await screen.findByText('Session 1');

      await timeSolve(12_340);

      expect(await screen.findByText('Your 12.34 s solve was not saved.')).toBeInTheDocument();
      expect(time()).toBe('12.34');
      expect(tiles()).toEqual(['#112.34Not saved']);

      delete api.failures['POST /solves'];
      await userEvent.click(screen.getByRole('button', { name: 'Retry save' }));

      await saved();
      await waitFor(() => expect(tiles()).toEqual(['#112.34']));
      expect(api.solves).toHaveLength(1);
    });

    it('goes on with Keep result and still says what is not saved', async () => {
      const api = stubSolvingApi();
      api.failures['POST /solves'] = 'network-error';
      renderTimer();
      await screen.findByText('Session 1');
      await timeSolve(12_340);

      await userEvent.click(await screen.findByRole('button', { name: 'Keep result' }));

      expect(screen.queryByText('Your 12.34 s solve was not saved.')).not.toBeInTheDocument();
      expect(screen.getByText('1 solve is not saved yet.')).toBeInTheDocument();

      // The next solve takes it along.
      delete api.failures['POST /solves'];
      await timeSolve(9_870);
      await waitFor(() => expect(api.solves).toHaveLength(2));
      await waitFor(() =>
        expect(screen.queryByText('1 solve is not saved yet.')).not.toBeInTheDocument(),
      );
    });

    it('saves what an earlier visit could not', async () => {
      const api = stubSolvingApi();
      api.failures['POST /solves'] = { status: 500 };
      const view = renderTimer();
      await screen.findByText('Session 1');
      await timeSolve(12_340);
      await screen.findByText('Your 12.34 s solve was not saved.');
      view.unmount();

      delete api.failures['POST /solves'];
      renderTimer();

      await waitFor(() => expect(api.solves).toHaveLength(1));
    });

    it('tells a visitor about solves that wait for their account', async () => {
      const api = stubSolvingApi();
      api.failures['POST /solves'] = 'network-error';
      renderTimer();
      await screen.findByText('Session 1');
      await timeSolve(12_340);
      await screen.findByText('Your 12.34 s solve was not saved.');

      act(() => setAuthState('anonymous'));

      expect(
        await screen.findByText(/1 solve from your account is not saved yet/),
      ).toBeInTheDocument();
    });

    it('stores a penalty beside the time', async () => {
      const api = stubSolvingApi();
      renderTimer();
      await screen.findByText('Session 1');
      await timeSolve(12_340);
      await saved();

      await userEvent.click(screen.getByRole('button', { name: '+2' }));

      await waitFor(() => expect(time()).toBe('14.34+'));
      expect(api.solves).toMatchObject([{ duration_ms: 12_340, penalty: 'PLUS_TWO' }]);
      await waitFor(() => expect(tiles()).toEqual(['#114.34+']));
    });

    it('takes a penalty back that could not be stored', async () => {
      const api = stubSolvingApi();
      renderTimer();
      await screen.findByText('Session 1');
      await timeSolve(12_340);
      await saved();
      api.failures[`PATCH /solves/${api.solves[0]?.id}`] = 'network-error';

      await userEvent.click(screen.getByRole('button', { name: 'DNF' }));

      expect(await screen.findByText('Penalty not changed')).toBeInTheDocument();
      expect(time()).toBe('12.34');
      expect(screen.getByRole('button', { name: 'DNF' })).toBeEnabled();
    });

    it('sends the penalty of an unsaved solve together with it', async () => {
      const api = stubSolvingApi();
      api.failures['POST /solves'] = 'network-error';
      renderTimer();
      await screen.findByText('Session 1');
      await timeSolve(12_340);
      await screen.findByText('Your 12.34 s solve was not saved.');

      await userEvent.click(screen.getByRole('button', { name: 'DNF' }));
      expect(time()).toBe('DNF');
      delete api.failures['POST /solves'];
      await userEvent.click(screen.getByRole('button', { name: 'Retry save' }));

      await waitFor(() => expect(api.solves).toMatchObject([{ penalty: 'DNF' }]));
    });

    it('can still time solves when the earlier ones cannot be loaded', async () => {
      const api = stubSolvingApi();
      api.failures['GET /solve-sessions'] = 'network-error';
      renderTimer();

      expect(await screen.findByText('Your solves could not be loaded.')).toBeInTheDocument();
      await timeSolve(12_340);
      expect(await screen.findByText('Your 12.34 s solve was not saved.')).toBeInTheDocument();
      expect(tiles()).toEqual(['12.34Not saved']);

      delete api.failures['GET /solve-sessions'];
      await userEvent.click(within(stage()).getByRole('button', { name: 'Retry save' }));
      await waitFor(() => expect(api.solves).toMatchObject([{ session_id: 'session-1' }]));
    });

    it('starts in the newest session until the user chooses another', async () => {
      const api = stubSolvingApi([session('session-2', 'Evening'), session('session-1', 'First')]);
      renderTimer();
      expect(await screen.findByText('Evening')).toBeInTheDocument();

      await userEvent.click(screen.getByRole('button', { name: 'Sessions' }));
      await userEvent.click(await screen.findByRole('button', { name: /^First/ }));
      expect(await screen.findByRole('heading', { name: /^First/ })).toBeInTheDocument();
      await timeSolve(12_340);

      await waitFor(() => expect(api.solves).toMatchObject([{ session_id: 'session-1' }]));
    });
  });
});
