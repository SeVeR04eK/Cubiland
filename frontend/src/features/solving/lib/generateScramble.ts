/** Far longer than a scramble takes, including loading the generator. */
export const SCRAMBLE_TIMEOUT_MS = 30_000;

/**
 * Generates a random-state 3×3×3 scramble in the style of the WCA, such as
 * "D2 R' F2 …". cubing.js does the search in a web worker, so the page stays
 * responsive; it is loaded on first use to keep it out of the main bundle.
 *
 * Rejects when the generator cannot be loaded or does not answer in time:
 * cubing.js waits forever for a worker that failed while starting. It also
 * keeps that worker, so after such a failure only reloading the page helps.
 */
export async function generateScramble(): Promise<string> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(
      () => reject(new Error('The scramble generator did not answer in time.')),
      SCRAMBLE_TIMEOUT_MS,
    );
  });

  try {
    return await Promise.race([randomScramble(), timeout]);
  } finally {
    clearTimeout(timer);
  }
}

async function randomScramble(): Promise<string> {
  const { randomScrambleForEvent } = await import('cubing/scramble');
  const scramble = await randomScrambleForEvent('333');
  return scramble.toString();
}
