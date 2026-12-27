import { inTime } from './inTime';

/**
 * Generates a random-state 3×3×3 scramble in the style of the WCA, such as
 * "D2 R' F2 …". cubing.js does the search in a web worker, so the page stays
 * responsive; it is loaded on first use to keep it out of the main bundle.
 */
export const generateScramble = () => inTime(randomScramble());

async function randomScramble(): Promise<string> {
  const { randomScrambleForEvent } = await import('cubing/scramble');
  const scramble = await randomScrambleForEvent('333');
  return scramble.toString();
}
