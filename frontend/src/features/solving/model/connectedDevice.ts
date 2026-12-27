import { t } from '@lingui/core/macro';
import { useEffect, useEffectEvent } from 'react';
import { create } from 'zustand';

import { type CubeState, SOLVED_CUBE } from '@/shared/lib/cubeState';
import { type Puzzle, USUAL_PUZZLE } from '@/shared/lib/puzzles';
import { toast } from '@/shared/ui';

import {
  connectCube,
  connectTimer,
  type CubeConnection,
  type CubeSignal,
  type ReportedTurn,
  type TimerConnection,
  type TimerSignal,
} from '../lib/bluetooth';
import { useTimeEntry } from './timeEntry';

export type DeviceKind = 'timer' | 'cube';
export type DeviceSignal = TimerSignal | CubeSignal;

interface ConnectedDevice {
  kind: DeviceKind | null;
  name: string;
  /** In percent, once a cube has told it. */
  battery: number | null;
  /** How the connected cube looks. */
  cube: CubeState | null;
}

const NONE: ConnectedDevice = { kind: null, name: '', battery: null, cube: null };

/** The timer or cube that is connected. It stays so on other pages, until the tab is closed. */
export const useConnectedDevice = create<ConnectedDevice>()(() => NONE);

/** What begins the solves with this puzzle; null for the hand on the keyboard or the screen. */
export function useStartingDevice(puzzle: Puzzle = USUAL_PUZZLE): DeviceKind | null {
  const kind = useConnectedDevice((state) => state.kind);
  return kind === 'cube' && puzzle !== USUAL_PUZZLE ? null : kind;
}

let timer: TimerConnection | null = null;
let cube: CubeConnection | null = null;
const listeners = new Set<(signal: DeviceSignal) => void>();

const report = (signal: DeviceSignal) => listeners.forEach((listener) => listener(signal));

/** Calls the listener for whatever the connected device reports while the component is there. */
export function useDeviceSignals(listener: (signal: DeviceSignal) => void) {
  const onSignal = useEffectEvent(listener);
  useEffect(() => {
    const listen = (signal: DeviceSignal) => onSignal(signal);
    listeners.add(listen);
    return () => void listeners.delete(listen);
  }, []);
}

function begin(device: Partial<ConnectedDevice>) {
  useConnectedDevice.setState({ ...NONE, ...device });
  // Whoever connects one does not type its times.
  useTimeEntry.setState({ isTyped: false });
}

/** Also called for a device that was just disconnected here, about which there is no news. */
function lose(kind: DeviceKind, lost: TimerConnection | CubeConnection | null) {
  if (!lost || lost !== (timer ?? cube)) return;
  forget();
  const isTimer = kind === 'timer';
  toast.error(
    isTimer ? t`Your timer is no longer connected` : t`Your cube is no longer connected`,
    {
      description: t`It may be switched off or too far away.`,
    },
  );
}

function forget() {
  timer = null;
  cube = null;
  useConnectedDevice.setState(NONE);
}

export function disconnectDevice() {
  const opened = timer ?? cube;
  forget();
  opened?.disconnect();
}

export async function addTimer() {
  let opened: TimerConnection | null = null;
  opened = await connectTimer(report, () => lose('timer', opened));
  disconnectDevice();
  timer = opened;
  begin({ kind: 'timer', name: 'GAN timer' });
}

export async function addCube(askAddress: () => Promise<string | null>) {
  let opened: CubeConnection | null = null;
  opened = await connectCube({
    askAddress,
    onTurn: (signal) => {
      useConnectedDevice.setState({ cube: signal.cube });
      report(signal);
    },
    onBattery: (battery) => useConnectedDevice.setState({ battery }),
    onLost: () => lose('cube', opened),
  });
  disconnectDevice();
  cube = opened;
  begin({ kind: 'cube', name: opened.name, cube: opened.cube });
  opened.askForBattery();
}

/** For a cube that was turned while it was not connected, or taken apart. */
export async function resetCube() {
  await cube?.reset();
  useConnectedDevice.setState({ cube: SOLVED_CUBE });
}

/** When the turns were made, in milliseconds since the first one. */
export const timesOfTurns = (turns: readonly ReportedTurn[]): number[] =>
  cube?.timesOf(turns) ?? [];
