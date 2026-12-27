import type { GanCubeMove } from 'gan-web-bluetooth';

import { type CubeState, cubeStateFromMoves, SOLVED_CUBE } from '@/shared/lib/cubeState';

import { forgetAddress, saveAddress, savedAddress } from './cubeAddresses';

/** What a timer on the table reports. */
export type TimerSignal =
  /** The hands are on it, letting go would start it, or they left too early. */
  | { kind: 'handsOn' | 'armed' | 'handsOff' }
  /** Its button was pressed, which sets it to zero, or its clock has started. */
  | { kind: 'reset' | 'started'; at: number }
  | { kind: 'stopped'; durationMs: number };

/** A turn as the cube reports it, with the times of its clock and of ours. */
export type ReportedTurn = GanCubeMove;

export interface CubeSignal {
  kind: 'turned';
  turn: ReportedTurn;
  /** On the clock of performance.now(), like the other times. */
  at: number;
  /** How the cube looked before the turn, and looks now. */
  before: CubeState;
  cube: CubeState;
}

export interface TimerConnection {
  disconnect: () => void;
}

export interface CubeConnection {
  name: string;
  cube: CubeState;
  disconnect: () => void;
  /** The answer comes to `onBattery`. */
  askForBattery: () => void;
  /** Tells the cube that it is solved, whatever it thinks. */
  reset: () => Promise<void>;
  /** When the turns were made, in milliseconds since the first one. */
  timesOf: (turns: readonly ReportedTurn[]) => number[];
}

/** The device was found but does not send what it should, for example with a wrong address. */
export class UnreadableDeviceError extends Error {}

/** The user does not give the address of the cube. */
export class NoAddressError extends Error {}

/** Only some browsers can: Chrome and Edge, but not Safari and Firefox. */
export const canUseBluetooth = () => 'bluetooth' in navigator;

/** Whether the device has Bluetooth and it is switched on. */
export const isBluetoothOn = (): Promise<boolean> => navigator.bluetooth.getAvailability();

// Only those who have such a device load it.
const loadLibrary = () => import('gan-web-bluetooth');

/** Loads the library early, because the browser asks for a device only right after a click. */
export const prepareBluetooth = () => void loadLibrary().catch(() => undefined);

export async function connectTimer(
  onSignal: (signal: TimerSignal) => void,
  onLost: () => void,
): Promise<TimerConnection> {
  const { connectGanTimer, GanTimerState } = await loadLibrary();
  const connection = await connectGanTimer();
  connection.events$.subscribe({
    next: ({ state, recordedTime }) => {
      switch (state) {
        case GanTimerState.HANDS_ON:
          return onSignal({ kind: 'handsOn' });
        case GanTimerState.GET_SET:
          return onSignal({ kind: 'armed' });
        case GanTimerState.HANDS_OFF:
          return onSignal({ kind: 'handsOff' });
        case GanTimerState.IDLE:
          return onSignal({ kind: 'reset', at: performance.now() });
        case GanTimerState.RUNNING:
          return onSignal({ kind: 'started', at: performance.now() });
        case GanTimerState.STOPPED:
          if (recordedTime) onSignal({ kind: 'stopped', durationMs: recordedTime.asTimestamp });
          return;
        case GanTimerState.DISCONNECT:
          return onLost();
      }
    },
    // After a message that it cannot read, the library sends no others.
    error: () => {
      connection.disconnect();
      onLost();
    },
  });
  return { disconnect: () => connection.disconnect() };
}

interface CubeOptions {
  /** Asks the user for the address of a cube, or answers null if they do not give it. */
  askAddress: () => Promise<string | null>;
  onTurn: (signal: CubeSignal) => void;
  /** In percent. */
  onBattery: (level: number) => void;
  onLost: () => void;
}

/** How long a cube may take to say how it looks. */
const ANSWER_LIMIT_MS = 5_000;

export async function connectCube({
  askAddress,
  onTurn,
  onBattery,
  onLost,
}: CubeOptions): Promise<CubeConnection> {
  const { connectGanCube, cubeTimestampLinearFit } = await loadLibrary();

  // The messages are encrypted with the address, which most browsers keep from websites.
  let deviceId = '';
  let address: string | null = null;
  let isRefused = false;
  const connection = await connectGanCube(async (device, isLastResort) => {
    deviceId = device.id;
    address = savedAddress(deviceId);
    if (address || !isLastResort) return address;
    address = await askAddress();
    isRefused = address === null;
    return address;
  }).catch((error: unknown) => {
    throw isRefused ? new NoAddressError() : error;
  });

  let cube: CubeState | null = null;
  try {
    await new Promise<void>((resolve, reject) => {
      const fail = () => reject(new UnreadableDeviceError());
      setTimeout(fail, ANSWER_LIMIT_MS);
      connection.events$.subscribe((event) => {
        switch (event.type) {
          case 'FACELETS':
            // Later ones say the same as the turns, which can come after them.
            cube ??= readFacelets(event.facelets);
            if (cube) resolve();
            return;
          case 'MOVE': {
            if (!cube) return;
            const before = cube;
            cube = cubeStateFromMoves(event.move, before);
            const at = event.localTimestamp ?? event.timestamp;
            return onTurn({ kind: 'turned', turn: event, at, before, cube });
          }
          case 'BATTERY':
            return onBattery(event.batteryLevel);
          case 'DISCONNECT':
            fail();
            return onLost();
        }
      });
      connection.sendCubeCommand({ type: 'REQUEST_FACELETS' }).catch(reject);
    });
  } catch (error) {
    forgetAddress(deviceId);
    await connection.disconnect().catch(() => undefined);
    throw error;
  }
  if (address) saveAddress(deviceId, address);

  return {
    name: connection.deviceName,
    cube: cube ?? SOLVED_CUBE,
    disconnect: () => void connection.disconnect().catch(() => undefined),
    askForBattery: () =>
      void connection.sendCubeCommand({ type: 'REQUEST_BATTERY' }).catch(() => undefined),
    reset: async () => {
      await connection.sendCubeCommand({ type: 'REQUEST_RESET' });
      cube = SOLVED_CUBE;
    },
    timesOf: (turns) => {
      // The clock of the cube is exact from turn to turn, but a little too fast or slow.
      let last = 0;
      return cubeTimestampLinearFit(turns.map((turn) => ({ ...turn }))).map(
        ({ cubeTimestamp }) => (last = Math.max(last, cubeTimestamp ?? 0)),
      );
    },
  };
}

const FACE_ORDER = ['U', 'R', 'F', 'D', 'L', 'B'] as const;
const COLORS: Record<string, string> = { U: 'W', R: 'R', F: 'G', D: 'Y', L: 'O', B: 'B' };

/** Reads the 54 stickers, face by face; null if they cannot be those of a cube. */
export function readFacelets(facelets: string): CubeState | null {
  const isCube =
    facelets.length === 54 && FACE_ORDER.every((face) => facelets.split(face).length === 10);
  if (!isCube) return null;
  const colors = [...facelets].map((face) => COLORS[face]).join('');
  return Object.fromEntries(
    FACE_ORDER.map((face, index) => [face, colors.slice(index * 9, (index + 1) * 9)]),
  ) as CubeState;
}
