import { useCallback, useEffect, useRef, useState } from 'react';

import { type Puzzle, USUAL_PUZZLE } from '@/shared/lib/puzzles';

import { generateScramble } from '../lib/generateScramble';

export type ScrambleState =
  { status: 'loading' } | { status: 'ready'; moves: string } | { status: 'error' };

export interface Scrambles {
  scramble: ScrambleState;
  /** A generator that could not start keeps failing until the page is loaded again. */
  needsReload: boolean;
  /** Whether there can be another scramble instead of this one. */
  canSkip: boolean;
  next: () => void;
}

const LOADING: ScrambleState = { status: 'loading' };

/**
 * The scramble to solve now. The following one is generated in the background,
 * so that it is there as soon as the solve ends. Each cube keeps its own, because
 * whoever comes back to one may have scrambled it already. A first one can be given
 * for the 3×3×3.
 */
export function useScrambles(puzzle: Puzzle = USUAL_PUZZLE, first?: string): Scrambles {
  const [scrambles, setScrambles] = useState<Partial<Record<Puzzle, ScrambleState>>>(
    first ? { [USUAL_PUZZLE]: { status: 'ready', moves: first } } : {},
  );
  const scramble = scrambles[puzzle] ?? LOADING;
  // Whether one was ever generated, and how often the last one failed.
  const [generates, setGenerates] = useState(false);
  const [failures, setFailures] = useState(0);
  const following = useRef(new Map<Puzzle, Promise<string>>());
  const latest = useRef(0);

  /** The following scramble, which is generated again when that has failed. */
  const prepare = useCallback((of: Puzzle) => {
    const known = following.current.get(of);
    if (known) return known;
    const prepared = generateScramble(of);
    following.current.set(of, prepared);
    prepared.catch(() => {
      if (following.current.get(of) === prepared) following.current.delete(of);
    });
    return prepared;
  }, []);

  const load = useCallback(
    async (of: Puzzle) => {
      const request = ++latest.current;
      const show = (state: ScrambleState) =>
        setScrambles((current) => ({ ...current, [of]: state }));
      try {
        const moves = await prepare(of);
        if (request !== latest.current) return;
        following.current.delete(of);
        show({ status: 'ready', moves });
        setGenerates(true);
        setFailures(0);
        void prepare(of);
      } catch {
        if (request !== latest.current) return;
        show({ status: 'error' });
        setFailures((count) => count + 1);
      }
    },
    [prepare],
  );

  const isReady = scramble.status === 'ready';
  const isReadyRef = useRef(isReady);
  useEffect(() => {
    isReadyRef.current = isReady;
  });
  useEffect(() => {
    if (isReadyRef.current) void prepare(puzzle);
    else void load(puzzle);
    return () => {
      latest.current += 1;
    };
  }, [load, prepare, puzzle]);

  function next() {
    setScrambles((current) => ({ ...current, [puzzle]: LOADING }));
    void load(puzzle);
  }

  return {
    scramble,
    needsReload: !generates && failures > 1,
    canSkip: true,
    next,
  };
}
