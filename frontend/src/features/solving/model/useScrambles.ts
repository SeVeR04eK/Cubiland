import { useCallback, useEffect, useRef, useState } from 'react';

import { generateScramble } from '../lib/generateScramble';

export type ScrambleState =
  { status: 'loading' } | { status: 'ready'; moves: string } | { status: 'error' };

/**
 * The scramble to solve now. The following one is generated in the background,
 * so that it is there as soon as the solve ends. A first one can be given.
 */
export function useScrambles(first?: string) {
  const [scramble, setScramble] = useState<ScrambleState>(
    first ? { status: 'ready', moves: first } : { status: 'loading' },
  );
  const [hasFirst] = useState(Boolean(first));
  // Whether one was ever generated, and how often the last one failed.
  const [generates, setGenerates] = useState(false);
  const [failures, setFailures] = useState(0);
  const following = useRef<Promise<string> | null>(null);
  const latest = useRef(0);

  const prepare = useCallback(() => {
    const prepared = generateScramble();
    following.current = prepared;
    // Generated again when it is needed.
    prepared.catch(() => {
      if (following.current === prepared) following.current = null;
    });
  }, []);

  const load = useCallback(async () => {
    const request = ++latest.current;
    const generated = following.current ?? generateScramble();
    following.current = null;
    try {
      const moves = await generated;
      if (request !== latest.current) return;
      setScramble({ status: 'ready', moves });
      setGenerates(true);
      setFailures(0);
      prepare();
    } catch {
      if (request !== latest.current) return;
      setScramble({ status: 'error' });
      setFailures((count) => count + 1);
    }
  }, [prepare]);

  useEffect(() => {
    if (hasFirst) prepare();
    else void load();
    return () => {
      latest.current += 1;
    };
  }, [hasFirst, load, prepare]);

  function next() {
    setScramble({ status: 'loading' });
    void load();
  }

  return {
    scramble,
    /** Whether a scramble was ever shown. */
    started: hasFirst || generates,
    /** A generator that could not start keeps failing until the page is loaded again. */
    needsReload: !generates && failures > 1,
    next,
  };
}
