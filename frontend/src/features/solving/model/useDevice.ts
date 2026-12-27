import { useMemo, useRef, useState } from 'react';

import type { CubeState } from '@/shared/lib/cubeState';
import { type Puzzle, scrambledCube } from '@/shared/lib/puzzles';

import type { ReportedTurn } from '../lib/bluetooth';
import { isSolved, solutionOf } from '../lib/cubeSolution';
import { followScramble, type ScrambleProgress } from '../lib/scrambleProgress';
import { STEP_COUNTS } from '../lib/steps';
import {
  type DeviceSignal,
  timesOfTurns,
  useConnectedDevice,
  useDeviceSignals,
  useStartingDevice,
} from './connectedDevice';
import type { useHoldTimer } from './useHoldTimer';

/** The API takes no longer solution. A cube that was turned that often was not solved in one go. */
const LONGEST_SOLUTION = 2_000;

type Follow = ReturnType<typeof followScramble>;

/** Follows the connected cube through the scramble, if there is one for this puzzle. */
export function useCubeProgress(puzzle: Puzzle, scramble: string | null) {
  const isCube = useStartingDevice(puzzle) === 'cube';
  const cube = useConnectedDevice((state) => state.cube);
  const follow = useMemo(
    () => (isCube && scramble && scrambledCube(scramble, puzzle) ? followScramble(scramble) : null),
    [isCube, scramble, puzzle],
  );

  interface Known {
    follow: Follow;
    cube: CubeState;
    progress: ScrambleProgress;
  }
  const [known, setKnown] = useState<Known | null>(null);
  // The same as the turns see it: two of them can come before a render.
  const latest = useRef(known);

  /** Without what is known, the way back from a wrong turn is lost. */
  const progressOf = (from: Known | null, at: CubeState, by: Follow) =>
    from?.follow === by && from.cube === at ? from.progress : by(at);

  return {
    progress: follow && cube && progressOf(known, cube, follow),
    /** Whether the cube was scrambled before this turn. */
    wasScrambled: (before: CubeState) =>
      follow !== null && progressOf(latest.current, before, follow).isScrambled,
    turn(before: CubeState, cube: CubeState, move: string) {
      if (!follow) return;
      const progress = follow(cube, progressOf(latest.current, before, follow), move);
      latest.current = { follow, cube, progress };
      setKnown(latest.current);
    },
  };
}

interface DeviceOptions {
  puzzle: Puzzle;
  scramble: string | null;
  cube: ReturnType<typeof useCubeProgress>;
  clock: ReturnType<typeof useHoldTimer>['device'];
}

/** Lets the connected timer or cube start and stop the clock. */
export function useDevice({ puzzle, scramble, cube, clock }: DeviceOptions) {
  const kind = useStartingDevice(puzzle);
  const turns = useRef<ReportedTurn[]>([]);

  function turned({ turn, at, before, cube: after }: Extract<DeviceSignal, { kind: 'turned' }>) {
    if (clock.isRunning()) {
      turns.current.push(turn);
      if (isSolved(after)) finish(turns.current);
      return;
    }
    if (cube.wasScrambled(before) && clock.start(at)) {
      turns.current = [turn];
      return;
    }
    cube.turn(before, after, turn.move);
  }

  function finish(made: ReportedTurn[]) {
    clock.stop(({ timed_steps }) => {
      const times = timesOfTurns(made);
      const { stepEnds, text } = solutionOf(
        scramble ?? '',
        made.map(({ move }, index) => ({ move, at: times[index] ?? 0 })),
        STEP_COUNTS[timed_steps],
      );
      return {
        durationMs: times.at(-1) ?? 0,
        stepEnds,
        solution: text.length > LONGEST_SOLUTION ? undefined : text,
      };
    });
  }

  useDeviceSignals((signal) => {
    if (kind === null) return;
    switch (signal.kind) {
      case 'handsOn':
        return clock.hold(false);
      case 'armed':
        return clock.hold(true);
      case 'handsOff':
        return clock.letGo();
      case 'reset':
        return clock.inspect(signal.at);
      case 'started':
        return void clock.start(signal.at);
      case 'stopped':
        // Hands on a timer cannot say when a step ends.
        return clock.stop(() => ({ durationMs: signal.durationMs, stepEnds: [] }));
      case 'turned':
        return turned(signal);
    }
  });
}
