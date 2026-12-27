import { act, cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { setAuthState } from '@/features/identity/test/fixtures';
import { DEFAULT_TIMER_SETTINGS, type TimerSettings } from '@/features/settings';

import { disconnectDevice } from '../model/connectedDevice';
import {
  holdSpace,
  releaseSpace,
  renderTimer,
  resetSolvingStores,
  session,
  stubSolvingApi,
} from '../test/fixtures';

vi.mock('../lib/generateScramble', () => ({ generateScramble: async () => "R U2 R'" }));
vi.mock('../lib/sound', () => ({ beep: vi.fn(), prepareSound: vi.fn() }));

/** Stands in for the library: what it is asked, and what the test lets the devices say. */
const gan = vi.hoisted(() => {
  type Observer = { next: (event: unknown) => void; error?: (error: unknown) => void };
  const channel = () => {
    const observers: Observer[] = [];
    return {
      events$: {
        subscribe: (given: Observer | Observer['next']) =>
          observers.push(typeof given === 'function' ? { next: given } : given),
      },
      say: (event: unknown) => observers.forEach(({ next }) => next(event)),
      fail: () => observers.forEach(({ error }) => error?.('Invalid event data')),
      clear: () => observers.splice(0),
      /** Whoever has listened until now, and does not hear the next device. */
      takeOver: () => {
        const earlier = observers.splice(0);
        return (event: unknown) => earlier.forEach(({ next }) => next(event));
      },
    };
  };
  const SOLVED = [...'URFDLB'].map((face) => face.repeat(9)).join('');
  return {
    timer: channel(),
    cube: channel(),
    disconnect: vi.fn(),
    commands: [] as string[],
    /** What the cube answers when it is asked how it looks. */
    facelets: SOLVED as string,
    SOLVED,
    refusal: null as unknown,
    address: null as string | null,
    hasAnswer: false,
  };
});

vi.mock('gan-web-bluetooth', () => ({
  GanTimerState: {
    DISCONNECT: 0,
    GET_SET: 1,
    HANDS_OFF: 2,
    RUNNING: 3,
    STOPPED: 4,
    IDLE: 5,
    HANDS_ON: 6,
    FINISHED: 7,
  },
  connectGanTimer: async () => {
    if (gan.refusal) throw gan.refusal;
    return { events$: gan.timer.events$, disconnect: gan.disconnect };
  },
  connectGanCube: async (
    addressOf: (device: { id: string }, isLastResort: boolean) => Promise<string | null>,
  ) => {
    if (gan.refusal) throw gan.refusal;
    const device = { id: 'cube-1' };
    gan.hasAnswer = false;
    gan.address = (await addressOf(device, false)) ?? (await addressOf(device, true));
    gan.hasAnswer = true;
    if (!gan.address) throw new Error('Unable to determine cube MAC address');
    return {
      deviceName: 'GANi3-7F2A',
      events$: gan.cube.events$,
      disconnect: async () => gan.disconnect(),
      sendCubeCommand: async ({ type }: { type: string }) => {
        gan.commands.push(type);
        if (type === 'REQUEST_FACELETS') {
          gan.cube.say({ type: 'FACELETS', facelets: gan.facelets });
        }
        if (type === 'REQUEST_BATTERY') gan.cube.say({ type: 'BATTERY', batteryLevel: 80 });
      },
    };
  },
  cubeTimestampLinearFit: (turns: { cubeTimestamp: number }[]) =>
    turns.map((turn) => ({ ...turn, cubeTimestamp: turn.cubeTimestamp - turns[0]!.cubeTimestamp })),
}));

const HANDS_ON = 6;
const GET_SET = 1;
const HANDS_OFF = 2;
const RUNNING = 3;
const STOPPED = 4;
const IDLE = 5;

const timerSays = (state: number, asTimestamp?: number) =>
  act(async () =>
    gan.timer.say({ state, recordedTime: asTimestamp === undefined ? undefined : { asTimestamp } }),
  );

/** Turns the cube, one move after the other, each at its time on the clock of the cube. */
async function turn(moves: string, times: number[] = []) {
  for (const [index, move] of moves.split(' ').entries()) {
    await act(async () =>
      gan.cube.say({
        type: 'MOVE',
        move,
        timestamp: performance.now(),
        localTimestamp: performance.now(),
        cubeTimestamp: times[index] ?? 0,
      }),
    );
  }
}

const phase = () => screen.getByRole('timer').dataset.phase;
const saved = (api: ReturnType<typeof stubSolvingApi>) =>
  api.requests.filter(({ request }) => request === 'POST /solves').map(({ body }) => body);
const tool = () => screen.findByRole('button', { name: 'Connect a timer or a cube' });

async function openTimer(settings: Partial<TimerSettings> = {}, sessions = [session('s', 'Mine')]) {
  const api = stubSolvingApi(sessions);
  api.settings = { ...DEFAULT_TIMER_SETTINGS, ...settings };
  api.features = { bluetooth: true };
  renderTimer();
  await screen.findByRole('button', { name: new RegExp(`^${sessions[0]!.name}`) });
  await screen.findByText('U2');
  return api;
}

async function connect(kind: 'timer' | 'cube') {
  const user = userEvent.setup();
  await user.click(await tool());
  await user.click(screen.getByRole('button', { name: `Connect ${kind}` }));
  if (kind === 'cube') {
    await user.type(await screen.findByLabelText('Bluetooth address'), 'ab12345d3412');
    await user.click(screen.getByRole('button', { name: 'Connect cube' }));
  }
  await screen.findByRole('button', { name: `Connected ${kind}` });
  return user;
}

describe('connecting a timer or a cube', () => {
  beforeEach(() => {
    setAuthState('authenticated');
    resetSolvingStores();
    vi.stubGlobal('navigator', { ...navigator, bluetooth: { getAvailability: async () => true } });
    Object.assign(gan, { commands: [], facelets: gan.SOLVED, refusal: null, address: null });
  });

  afterEach(() => {
    act(() => disconnectDevice());
    gan.timer.clear();
    gan.cube.clear();
    gan.disconnect.mockClear();
    vi.unstubAllGlobals();
  });

  it('is not offered by a browser without Bluetooth', async () => {
    vi.unstubAllGlobals();
    await openTimer();
    expect(screen.queryByRole('button', { name: /^Connect/ })).not.toBeInTheDocument();
  });

  it('says why it was not possible, but not when the user has chosen nothing', async () => {
    const user = userEvent.setup();
    await openTimer();
    await user.click(await tool());

    gan.refusal = new DOMException('User cancelled the chooser.', 'NotFoundError');
    await user.click(screen.getByRole('button', { name: 'Connect timer' }));
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Connect timer' })).not.toBeDisabled(),
    );
    expect(screen.queryByText(/did not answer|switched off/)).not.toBeInTheDocument();

    vi.stubGlobal('navigator', { ...navigator, bluetooth: { getAvailability: async () => false } });
    await user.click(screen.getByRole('button', { name: 'Connect timer' }));
    expect(await screen.findByText(/^Bluetooth is switched off/)).toBeInTheDocument();

    gan.refusal = new DOMException('Connection failed', 'NetworkError');
    await user.click(screen.getByRole('button', { name: 'Connect cube' }));
    expect(await screen.findByText(/^The cube did not answer/)).toBeInTheDocument();
  });

  describe('with a timer', () => {
    it('follows the hands on it and saves the time that it shows', async () => {
      const api = await openTimer();
      await connect('timer');
      expect(screen.getByText(/^Put your hands on your timer/)).toBeInTheDocument();

      await timerSays(HANDS_ON);
      expect(phase()).toBe('holding');
      await timerSays(HANDS_OFF);
      expect(phase()).toBe('ready');

      await timerSays(HANDS_ON);
      await timerSays(GET_SET);
      expect(phase()).toBe('armed');
      await timerSays(RUNNING);
      expect(phase()).toBe('running');
      await timerSays(STOPPED, 11_234);

      expect(phase()).toBe('ready');
      expect(saved(api)).toMatchObject([
        { duration_ms: 11_234, step_ends_ms: null, penalty: 'NONE', scramble: "R U2 R'" },
      ]);
    });

    it('leaves the start to it, and begins the inspection with its button or the spacebar', async () => {
      await openTimer({ inspection: '15S' });
      await connect('timer');

      await timerSays(IDLE);
      expect(phase()).toBe('inspecting');
      // The spacebar would start it by hand.
      act(() => void holdSpace());
      expect(phase()).toBe('inspecting');
      act(() => void releaseSpace());
      await timerSays(GET_SET);
      await timerSays(RUNNING);
      expect(phase()).toBe('running');
      await timerSays(STOPPED, 9_000);

      act(() => void holdSpace());
      act(() => void releaseSpace());
      expect(phase()).toBe('inspecting');
    });

    it('does not start without the hands when nothing is inspected', async () => {
      await openTimer({ hold_duration_ms: 0 });
      await connect('timer');
      act(() => void holdSpace());
      act(() => void releaseSpace());
      await timerSays(IDLE);
      expect(phase()).toBe('ready');
    });

    it('leaves a solve that the hands on it hold to them', async () => {
      await openTimer();
      await connect('timer');
      await timerSays(HANDS_ON);
      await timerSays(GET_SET);

      act(() => void holdSpace());
      act(() => void releaseSpace());
      expect(phase()).toBe('armed');

      await timerSays(RUNNING);
      expect(phase()).toBe('running');
    });

    it('goes back to the spacebar when the connection is lost', async () => {
      await openTimer({ hold_duration_ms: 0 });
      await connect('timer');
      act(() => gan.timer.fail());

      expect((await screen.findAllByText('Your timer is no longer connected'))[0]).toBeVisible();
      expect(await tool()).toBeInTheDocument();
      act(() => void holdSpace());
      expect(phase()).toBe('armed');
    });

    it('can be disconnected, about which there is no message', async () => {
      await openTimer();
      const user = await connect('timer');
      await user.click(screen.getByRole('button', { name: 'Connected timer' }));
      await user.click(screen.getByRole('button', { name: 'Disconnect' }));

      expect(await tool()).toBeInTheDocument();
      expect(gan.disconnect).toHaveBeenCalledOnce();
      await timerSays(0);
      expect(screen.queryByText('Your timer is no longer connected')).not.toBeInTheDocument();
    });
  });

  describe('with a cube', () => {
    it('follows the scramble and shows the way back from a wrong turn', async () => {
      await openTimer();
      await connect('cube');
      const scramble = screen.getByRole('heading', { name: 'Scramble' }).parentElement!;
      const guide = () => within(scramble).getByRole('status').textContent;
      expect(guide()).toBe('White on top, green in front.');

      await turn('R U F');
      expect(guide()).toBe("Turn back: F'");
      await turn("F' U");
      expect(guide()).toBe('White on top, green in front.');
      await turn("R'");
      expect(guide()).toBe('Your cube is scrambled.');
      expect(phase()).toBe('ready');
    });

    it('times from the first turn until it is solved, and saves the steps and the solution', async () => {
      const api = await openTimer({ timed_steps: 'CROSS_F2L_OLL_PLL' });
      await connect('cube');
      await turn("R U U R'");

      await turn("R U U R'", [5_000, 5_400, 5_700, 6_300]);

      expect(phase()).toBe('ready');
      expect(saved(api)).toMatchObject([
        {
          duration_ms: 1_300,
          // So few turns are a cross on the left with all but the last one of them.
          step_ends_ms: [700, 700, 700],
          reconstruction: "R U2 // Cross\nR' // PLL",
          scramble: "R U2 R'",
        },
      ]);
      // The next scramble begins with the solved cube.
      await turn('R');
      expect(screen.getByText('White on top, green in front.')).toBeInTheDocument();
    });

    it('can be stopped by hand when the solve is given up', async () => {
      const api = await openTimer();
      await connect('cube');
      await turn("R U U R' D");
      expect(phase()).toBe('running');
      await act(async () => {
        holdSpace(performance.now() + 5_000);
        releaseSpace();
      });

      expect(phase()).toBe('ready');
      expect(saved(api)[0]).not.toHaveProperty('reconstruction');
      expect(screen.getByText('Solve your cube first.')).toBeInTheDocument();
    });

    it('inspects only once it is scrambled', async () => {
      await openTimer({ inspection: '15S' });
      await connect('cube');
      act(() => void holdSpace());
      act(() => void releaseSpace());
      expect(phase()).toBe('ready');

      await turn("R U U R'");
      act(() => void holdSpace());
      act(() => void releaseSpace());
      expect(phase()).toBe('inspecting');
      await turn('D');
      expect(phase()).toBe('running');
    });

    it('remembers its address, and asks again after one that is wrong', async () => {
      const user = userEvent.setup();
      vi.useFakeTimers({ shouldAdvanceTime: true, toFake: ['setTimeout'] });
      await openTimer();
      gan.facelets = 'garbage';
      await user.click(await tool());
      await user.click(screen.getByRole('button', { name: 'Connect cube' }));
      const field = await screen.findByLabelText('Bluetooth address');
      expect(field).toHaveFocus();
      await user.type(field, 'AB:12{Enter}');
      expect(screen.getByText(/^An address has 12 digits/)).toBeInTheDocument();
      await user.clear(field);
      await user.type(field, 'AB:12:34:5D:34:13{Enter}');
      await act(() => vi.advanceTimersByTimeAsync(5_000));
      expect(await screen.findByText(/its messages cannot be read/)).toBeInTheDocument();
      vi.useRealTimers();

      gan.facelets = gan.SOLVED;
      await user.click(screen.getByRole('button', { name: 'Connect cube' }));
      await user.type(
        await screen.findByLabelText('Bluetooth address'),
        'AB:12:34:5D:34:12{Enter}',
      );
      await user.click(await screen.findByRole('button', { name: 'Connected cube' }));
      expect(screen.getByText('GANi3-7F2A, battery at 80%')).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: 'Disconnect' }));

      await user.click(await tool());
      await user.click(screen.getByRole('button', { name: 'Connect cube' }));
      expect(await screen.findByRole('button', { name: 'Connected cube' })).toBeInTheDocument();
      expect(gan.address).toBe('AB:12:34:5D:34:12');
    });

    it('is not kept waiting for its address when another page opens', async () => {
      await openTimer();
      const user = userEvent.setup();
      await user.click(await tool());
      await user.click(screen.getByRole('button', { name: 'Connect cube' }));
      await screen.findByLabelText('Bluetooth address');
      expect(gan.hasAnswer).toBe(false);

      cleanup();

      await waitFor(() => expect(gan.hasAnswer).toBe(true));
      expect(gan.address).toBeNull();
    });

    it('stays when an earlier one says that it is no longer there', async () => {
      await openTimer();
      const user = await connect('cube');
      const earlier = gan.cube.takeOver();
      await user.click(screen.getByRole('button', { name: 'Connected cube' }));
      await user.click(screen.getByRole('button', { name: 'Disconnect' }));
      await user.click(await tool());
      await user.click(screen.getByRole('button', { name: 'Connect cube' }));
      await screen.findByRole('button', { name: 'Connected cube' });

      act(() => earlier({ type: 'DISCONNECT' }));

      expect(screen.getByRole('button', { name: 'Connected cube' })).toBeInTheDocument();
      expect(screen.queryByText(/is no longer connected/)).not.toBeInTheDocument();
    });

    it('is told that it is solved when its turns were missed', async () => {
      gan.facelets = 'RRRUUUUUU' + gan.SOLVED.slice(9).replace('RRR', 'UUU');
      await openTimer();
      const user = await connect('cube');
      expect(screen.getByText('Solve your cube first.')).toBeInTheDocument();

      await user.click(screen.getByRole('button', { name: 'Connected cube' }));
      await user.click(screen.getByRole('button', { name: 'My cube is solved' }));
      expect(await screen.findByText(/begins with a solved cube again/)).toBeInTheDocument();
      expect(gan.commands).toContain('REQUEST_RESET');
      expect(screen.getByText('White on top, green in front.')).toBeInTheDocument();
    });

    it('does nothing in a session for another cube', async () => {
      await openTimer({ hold_duration_ms: 0 }, [session('s', 'Big', 'CUBE_4')]);
      await connect('cube');
      expect(screen.queryByText('White on top, green in front.')).not.toBeInTheDocument();
      act(() => void holdSpace());
      expect(phase()).toBe('armed');
    });
  });
});
