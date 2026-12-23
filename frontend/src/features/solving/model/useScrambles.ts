import { useCallback, useEffect, useRef, useState } from 'react';

import { generateScramble } from '../lib/generateScramble';

export type ScrambleState =
  { status: 'loading' } | { status: 'ready'; moves: string } | { status: 'error' };

/**
 * The scramble to solve now. The following one is generated in the background,
 * so that it is there as soon as the solve ends.
 */
export function useScrambles() {
  const [scramble, setScramble] = useState<ScrambleState>({ status: 'loading' });
  // Whether a scramble was ever shown, and how often the last one failed.
  const [started, setStarted] = useState(false);
  const [failures, setFailures] = useState(0);
  const following = useRef<Promise<string> | null>(null);
  const latest = useRef(0);

  const load = useCallback(async () => {
    const request = ++latest.current;
    const generated = following.current ?? generateScramble();
    following.current = null;
    try {
      const moves = await generated;
      if (request !== latest.current) return;
      setScramble({ status: 'ready', moves });
      setStarted(true);
      setFailures(0);
      const prepared = generateScramble();
      following.current = prepared;
      // Generated again when it is needed.
      prepared.catch(() => {
        if (following.current === prepared) following.current = null;
      });
    } catch {
      if (request !== latest.current) return;
      setScramble({ status: 'error' });
      setFailures((count) => count + 1);
    }
  }, []);

  useEffect(() => {
    void load();
    return () => {
      latest.current += 1;
    };
  }, [load]);

  function next() {
    setScramble({ status: 'loading' });
    void load();
  }

  return { scramble, started, failures, next };
}
