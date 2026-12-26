import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { setAuthState } from '@/features/identity/test/fixtures';
import { DEFAULT_TIMER_SETTINGS, type TimerSettings } from '@/features/settings';

import {
  holdSpace,
  releaseSpace,
  renderTimer,
  resetSolvingStores,
  session,
  stubSolvingApi,
  timeSolve,
  untilArmed,
} from '../test/fixtures';

// jsdom has no web workers, so the scrambles are made up here.
vi.mock('../lib/generateScramble', () => ({ generateScramble: async () => "R U R'" }));
const { beep } = vi.hoisted(() => ({ beep: vi.fn() }));
vi.mock('../lib/sound', () => ({ beep, prepareSound: vi.fn() }));

const time = () => screen.getByRole('timer').textContent;
const running = () => screen.queryByRole('button', { name: 'Stop solve' }) !== null;
const inspecting = () => screen.queryByRole('button', { name: 'Cancel' }) !== null;
const armed = () => screen.getByRole('timer').dataset.phase === 'armed';
const saves = (api: ReturnType<typeof stubSolvingApi>) =>
  api.requests.filter(({ request }) => request === 'POST /solves').map(({ body }) => body);

/** Opens the timer of a user with these settings, once they are loaded. */
async function openTimer(settings: Partial<TimerSettings>) {
  const api = stubSolvingApi();
  api.settings = { ...DEFAULT_TIMER_SETTINGS, ...settings };
  const view = renderTimer();
  await screen.findByRole('timer');
  await screen.findByRole('button', { name: 'Session 1' });
  await act(async () => {});
  return { api, ...view };
}

function tapSpace(at: number) {
  holdSpace(at);
  releaseSpace(at);
}

/** Holds long enough and starts the solve at the given time. */
async function start(at: number) {
  holdSpace(at - 1_000);
  await untilArmed();
  releaseSpace(at);
}

const stop = (at: number) =>
  act(async () => {
    holdSpace(at);
    releaseSpace(at + 50);
  });

describe('the timer with settings', () => {
  beforeEach(() => {
    resetSolvingStores();
    setAuthState('authenticated');
    beep.mockReset();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  describe('inspection', () => {
    it('begins with a press and ends when the solve starts', async () => {
      const { api } = await openTimer({ inspection: '15S' });
      expect(screen.getByRole('button', { name: 'Start inspection' })).toBeInTheDocument();

      holdSpace(1_000);
      expect(inspecting()).toBe(false);
      releaseSpace(1_100);
      expect(inspecting()).toBe(true);
      expect(running()).toBe(false);

      await start(11_000);
      expect(inspecting()).toBe(false);
      expect(running()).toBe(true);

      await stop(21_500);
      expect(time()).toBe('10.50');
      await waitFor(() =>
        expect(saves(api)).toMatchObject([{ duration_ms: 10_500, penalty: 'NONE' }]),
      );
    });

    it.each([
      [16_500, 'PLUS_TWO', '12.00+'],
      [17_500, 'DNF', 'DNF'],
    ])('gives a solve that starts after %i ms %s, beside its time', async (at, penalty, shown) => {
      const { api } = await openTimer({ inspection: '15S' });
      tapSpace(0);
      await start(at);
      await stop(at + 10_000);

      expect(time()).toBe(shown);
      await waitFor(() => expect(saves(api)).toMatchObject([{ duration_ms: 10_000, penalty }]));
    });

    it('lets the user take its penalty back', async () => {
      const { api } = await openTimer({ inspection: '15S' });
      tapSpace(0);
      await start(16_500);
      await stop(26_500);
      const plusTwo = screen.getByRole('button', { name: '+2' });
      expect(plusTwo).toHaveAttribute('aria-pressed', 'true');

      await userEvent.click(plusTwo);

      expect(time()).toBe('10.00');
      await waitFor(() =>
        expect(api.solves).toMatchObject([{ duration_ms: 10_000, penalty: 'NONE' }]),
      );
    });

    it.each([{ inspection: '17S' }, { inspection: '15S', time_penalties: 'MANUAL' }] as const)(
      'gives no penalty with %o',
      async (settings) => {
        await openTimer(settings);
        tapSpace(0);
        await start(30_000);
        await stop(40_000);

        expect(time()).toBe('10.00');
      },
    );

    it('goes on when the hold was too short', async () => {
      await openTimer({ inspection: '15S' });
      tapSpace(0);

      holdSpace(1_000);
      releaseSpace(1_100);

      expect(inspecting()).toBe(true);
      expect(running()).toBe(false);
    });

    it('is cancelled with Escape or the button, without a solve', async () => {
      const { api } = await openTimer({ inspection: '15S' });
      tapSpace(0);
      fireEvent.keyDown(document.body, { key: 'Escape' });
      expect(inspecting()).toBe(false);

      tapSpace(1_000);
      await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));

      expect(inspecting()).toBe(false);
      expect(time()).toBe('0.00');
      expect(saves(api)).toEqual([]);
    });

    it('begins with a tap', async () => {
      await openTimer({ inspection: '15S' });
      const touch = { pointerType: 'touch', isPrimary: true, bubbles: true };

      fireEvent(screen.getByRole('timer'), new PointerEvent('pointerdown', touch));
      expect(inspecting()).toBe(false);
      fireEvent(screen.getByRole('timer'), new PointerEvent('pointerup', touch));

      expect(inspecting()).toBe(true);
    });

    it('can be used with buttons alone', async () => {
      await openTimer({ inspection: '15S' });
      screen.getByRole('button', { name: 'Start inspection' }).focus();

      await userEvent.keyboard('{Enter}');
      expect(inspecting()).toBe(true);
      // The key is still held down.
      const repeated = fireEvent.keyDown(document.activeElement!, { key: 'Enter', repeat: true });
      expect(repeated).toBe(false);

      await userEvent.keyboard('{Enter}');
      expect(running()).toBe(true);
    });

    it('counts down, and alerts after 8 and 12 seconds', async () => {
      await openTimer({ inspection: '15S' });
      vi.useFakeTimers();
      tapSpace(performance.now());
      const pass = (ms: number) => act(async () => void vi.advanceTimersByTime(ms));

      await pass(100);
      expect(time()).toBe('15');
      await pass(7_000);
      expect(time()).toBe('8');
      expect(beep).not.toHaveBeenCalled();

      await pass(1_000);
      expect(screen.getByText('8 seconds')).toBeInTheDocument();
      expect(beep).toHaveBeenLastCalledWith(1);
      await pass(2_000);
      expect(screen.queryByText('8 seconds')).not.toBeInTheDocument();

      await pass(2_000);
      expect(screen.getByText('12 seconds')).toBeInTheDocument();
      expect(beep).toHaveBeenLastCalledWith(2);
      await pass(3_000);
      expect(time()).toBe('+2');
      await pass(2_000);
      expect(time()).toBe('DNF');
      expect(beep).toHaveBeenCalledTimes(2);
    });

    it('is silent and without a number on request', async () => {
      await openTimer({
        inspection: '15S',
        inspection_alerts: false,
        inspection_countdown: false,
      });
      vi.useFakeTimers();
      tapSpace(performance.now());

      await act(async () => void vi.advanceTimersByTime(12_500));

      expect(time()).toBe('Inspect');
      expect(screen.queryByText(/^\d+ seconds$/)).not.toBeInTheDocument();
      expect(beep).not.toHaveBeenCalled();
    });
  });

  describe('start and stop', () => {
    it('starts at once without a hold', async () => {
      await openTimer({ hold_duration_ms: 0 });

      holdSpace(1_000);
      expect(armed()).toBe(true);
      releaseSpace(1_010);

      expect(running()).toBe(true);
    });

    it('needs the longer hold', async () => {
      await openTimer({ hold_duration_ms: 550 });
      vi.useFakeTimers();

      holdSpace(0);
      act(() => void vi.advanceTimersByTime(549));
      expect(armed()).toBe(false);
      act(() => void vi.advanceTimersByTime(1));
      expect(armed()).toBe(true);
    });

    it('stops only on the spacebar or a touch, if chosen', async () => {
      await openTimer({ stop_trigger: 'SPACE', hold_duration_ms: 0 });
      tapSpace(1_000);

      fireEvent.keyDown(document.body, { key: 'Enter', code: 'Enter' });
      await userEvent.click(document.body);
      expect(running()).toBe(true);
      await stop(5_000);
      expect(running()).toBe(false);

      tapSpace(6_000);
      expect(running()).toBe(true);
      const touch = { pointerType: 'touch', isPrimary: true, bubbles: true };
      await act(async () => void fireEvent(document.body, new PointerEvent('pointerdown', touch)));
      expect(running()).toBe(false);
    });
  });

  it.each([
    ['SECONDS', '0', '12'],
    ['MILLISECONDS', '0.000', '12.459'],
  ] as const)('shows times in %s', async (time_precision, before, after) => {
    await openTimer({ time_precision });
    expect(time()).toBe(before);

    await timeSolve(12_459);

    expect(time()).toBe(after);
    const [, solve] = within(screen.getByRole('table', { name: 'Last solves' })).getAllByRole(
      'row',
    );
    expect(within(solve!).getAllByRole('cell')[0]).toHaveTextContent(`PB${after}`);
  });

  describe('without auto-save', () => {
    it('saves a solve only on request, with the penalty it has by then', async () => {
      const { api } = await openTimer({ auto_save_solves: false });
      await timeSolve(9_000);
      expect(screen.getByText('This solve is not saved.')).toBeInTheDocument();
      await userEvent.click(screen.getByRole('button', { name: '+2' }));
      expect(time()).toBe('11.00+');
      expect(saves(api)).toEqual([]);

      await userEvent.click(screen.getByRole('button', { name: 'Save solve' }));

      await waitFor(() =>
        expect(api.solves).toMatchObject([{ duration_ms: 9_000, penalty: 'PLUS_TWO' }]),
      );
      expect(screen.queryByRole('button', { name: 'Save solve' })).not.toBeInTheDocument();
    });

    it('drops a solve that was not saved with the next one', async () => {
      const { api } = await openTimer({ auto_save_solves: false });
      await timeSolve(9_000);
      await timeSolve(8_000);

      await userEvent.click(screen.getByRole('button', { name: 'Save solve' }));

      await waitFor(() => expect(api.solves).toHaveLength(1));
      expect(api.solves[0]).toMatchObject({ duration_ms: 8_000 });
    });
  });

  describe('without auto-save, on the way to another page', () => {
    async function leaveWithSolve() {
      const view = await openTimer({ auto_save_solves: false });
      await timeSolve(9_000);
      act(() => void view.router.navigate('/login'));
      const question = within(
        await screen.findByRole('dialog', { name: 'One solve is not saved' }),
      );
      expect(question.getByText(/9\.00 s is lost/)).toBeInTheDocument();
      expect(view.router.state.location.pathname).toBe('/timer');
      return { ...view, question };
    }

    it('saves the solve on request', async () => {
      const { api, router, question } = await leaveWithSolve();

      await userEvent.click(question.getByRole('button', { name: 'Save and leave' }));

      expect(router.state.location.pathname).toBe('/login');
      await waitFor(() => expect(api.solves).toMatchObject([{ duration_ms: 9_000 }]));
    });

    it('stays with the solve on request', async () => {
      const { api, router, question } = await leaveWithSolve();

      await userEvent.click(question.getByRole('button', { name: 'Stay here' }));

      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(router.state.location.pathname).toBe('/timer');
      expect(saves(api)).toEqual([]);
      expect(screen.getByRole('button', { name: 'Save solve' })).toBeInTheDocument();
    });

    it('leaves the solve behind on request', async () => {
      const { api, router, question } = await leaveWithSolve();

      await userEvent.click(question.getByRole('button', { name: 'Leave without it' }));

      expect(router.state.location.pathname).toBe('/login');
      expect(saves(api)).toEqual([]);
    });

    it('stays with Escape', async () => {
      const { router } = await leaveWithSolve();

      fireEvent(screen.getByRole('dialog'), new Event('cancel', { cancelable: true }));

      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
      expect(router.state.location.pathname).toBe('/timer');
      expect(screen.getByRole('button', { name: 'Save solve' })).toBeInTheDocument();
    });

    it('asks nothing when every solve is saved', async () => {
      const { router, api } = await openTimer({});
      await timeSolve(9_000);
      await waitFor(() => expect(api.solves).toHaveLength(1));

      await act(() => router.navigate('/login'));

      expect(router.state.location.pathname).toBe('/login');
    });
  });

  describe('without auto-save, a solve that waits for Save solve', () => {
    async function deleteSession(name: string) {
      await userEvent.click(screen.getByRole('button', { name: 'Session 2' }));
      await userEvent.click(screen.getByRole('button', { name: 'Rename, move or delete' }));
      await userEvent.click(screen.getByRole('button', { name: `Delete ${name}` }));
      await userEvent.click(screen.getByRole('button', { name: 'Delete session' }));
    }

    it.each([
      ['stays when another session is deleted', 'Session 1', true],
      ['goes with its own session', 'Session 2', false],
    ])('%s', async (_what, deleted, stays) => {
      const api = stubSolvingApi([
        session('session-2', 'Session 2'),
        session('session-1', 'Session 1'),
      ]);
      api.settings = { ...DEFAULT_TIMER_SETTINGS, auto_save_solves: false };
      renderTimer();
      await screen.findByRole('button', { name: 'Session 2' });
      await timeSolve(9_000);

      await deleteSession(deleted);
      await waitFor(() => expect(api.sessions).toHaveLength(1));
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

      expect(screen.queryByRole('button', { name: 'Save solve' }) !== null).toBe(stays);
    });

    it('does not keep an earlier one from being sent again', async () => {
      const { api } = await openTimer({ auto_save_solves: false });
      api.failures['POST /solves'] = { status: 503 };
      await timeSolve(9_000);
      await userEvent.click(screen.getByRole('button', { name: 'Save solve' }));
      await screen.findByText('This solve is not saved yet.');

      api.failures = {};
      await timeSolve(8_000);

      await waitFor(() => expect(api.solves).toMatchObject([{ duration_ms: 9_000 }]));
      expect(screen.getByRole('button', { name: 'Save solve' })).toBeInTheDocument();
    });
  });

  describe('without saved settings', () => {
    it.each(['pending', 'network-error'] as const)(
      'works with the defaults while loading them is %s',
      async (failure) => {
        const api = stubSolvingApi();
        api.settings = { ...DEFAULT_TIMER_SETTINGS, inspection: '15S' };
        api.failures['GET /users/me/settings'] = failure;
        renderTimer();

        await timeSolve(9_000);

        expect(time()).toBe('9.00');
        await waitFor(() => expect(api.solves).toHaveLength(1));
      },
    );

    it('says that they could not be loaded, and loads them on request', async () => {
      const api = stubSolvingApi();
      api.settings = { ...DEFAULT_TIMER_SETTINGS, inspection: '15S' };
      api.failures['GET /users/me/settings'] = 'network-error';
      renderTimer();
      expect(
        await screen.findByText('Your timer settings could not be loaded'),
      ).toBeInTheDocument();

      api.failures = {};
      await userEvent.click(screen.getByRole('button', { name: 'Try again' }));

      expect(await screen.findByRole('button', { name: 'Start inspection' })).toBeInTheDocument();
      expect(screen.queryByText(/could not be loaded/)).not.toBeInTheDocument();
    });

    it('does not ask for a visitor’s settings', async () => {
      setAuthState('anonymous');
      const api = stubSolvingApi();
      renderTimer();

      await timeSolve(9_000);

      expect(api.requests).toEqual([]);
    });
  });

  it('leaves a running solve alone when the settings change', async () => {
    const { api, client } = await openTimer({});
    await start(2_000);

    api.settings = {
      ...DEFAULT_TIMER_SETTINGS,
      stop_trigger: 'SPACE',
      auto_save_solves: false,
      inspection: '15S',
    };
    act(() => void client.setQueryData(['timer-settings'], api.settings));
    await act(async () => void fireEvent.keyDown(document.body, { key: 'Enter', code: 'Enter' }));

    // Any key still stopped it, and it was saved.
    expect(running()).toBe(false);
    expect(screen.queryByRole('button', { name: 'Save solve' })).not.toBeInTheDocument();
    // The next one goes by the new settings.
    tapSpace(5_000);
    expect(inspecting()).toBe(true);
  });
});
