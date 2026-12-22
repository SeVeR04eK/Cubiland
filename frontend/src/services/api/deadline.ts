import { ApiError, NETWORK_ERROR_STATUS } from './ApiError';

/**
 * Stops waiting for a request after `ms`, without aborting it. For requests
 * that change a session or an account: the server may still complete them, so
 * the caller keeps the promise and acts on the answer whenever it arrives.
 */
export async function withDeadline<T>(request: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => {
      reject(new ApiError(NETWORK_ERROR_STATUS, 'TIMEOUT', 'The server did not answer in time.'));
    }, ms);
  });
  try {
    return await Promise.race([request, deadline]);
  } finally {
    clearTimeout(timer);
  }
}

/** Whether a failed request may have succeeded on the server all the same. */
export function isUnconfirmed(error: unknown): boolean {
  return !(error instanceof ApiError) || error.isNetworkError;
}
