import type { Puzzle } from '@/shared/lib/puzzles';

import { inTime } from './inTime';

/** The competitions of the WCA whose scrambles fit. */
const EVENTS: Record<Puzzle, string> = { CUBE_2: '222', CUBE_3: '333', CUBE_4: '444' };

/** The search for a 4×4×4 first fills large tables, which takes a slow phone a while. */
const LONG_TIMEOUT_MS = 120_000;

/**
 * Generates a random-state scramble in the style of the WCA, such as "D2 R' F2 …".
 * cubing.js does the search in a web worker, so the page stays responsive; it is
 * loaded on first use to keep it out of the main bundle.
 */
export const generateScramble = (puzzle: Puzzle) =>
  inTime(randomScramble(puzzle), puzzle === 'CUBE_4' ? LONG_TIMEOUT_MS : undefined);

async function randomScramble(puzzle: Puzzle): Promise<string> {
  const { randomScrambleForEvent } = await import('cubing/scramble');
  const scramble = await randomScrambleForEvent(EVENTS[puzzle]);
  return scramble.toString();
}
