/** Far longer than a scramble takes, including loading the generator. */
export const SCRAMBLE_TIMEOUT_MS = 30_000;

/**
 * Rejects when cubing.js cannot be loaded or does not answer in time: it waits
 * forever for a worker that failed while starting. It also keeps that worker, so
 * after such a failure only reloading the page helps.
 */
export async function inTime<Answer>(
  work: Promise<Answer>,
  timeoutMs = SCRAMBLE_TIMEOUT_MS,
): Promise<Answer> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(
      () => reject(new Error('The scramble generator did not answer in time.')),
      timeoutMs,
    );
  });

  try {
    return await Promise.race([work, timeout]);
  } finally {
    clearTimeout(timer);
  }
}
