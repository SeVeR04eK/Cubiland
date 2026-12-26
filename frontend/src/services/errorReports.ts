import { ApiError, apiRequest } from './api';

/** Enough to notice a problem. A page that fails in a loop must not send more. */
const MAX_REPORTS = 5;
const reported = new Set<string>();

/**
 * Sends an error that nobody expected to the API, which writes it to its log.
 * What the API itself answers is not an error of this kind.
 */
export function reportError(error: unknown): void {
  if (error instanceof ApiError) return;
  const { message, stack } = describe(error);
  if (isFromElsewhere(message, stack) || reported.has(message) || reported.size >= MAX_REPORTS) {
    return;
  }
  reported.add(message);
  // Without the query, which can hold the token of an emailed link.
  const page = window.location.pathname.slice(0, 200);
  const body = { message: message.slice(0, 500), stack: stack?.slice(0, 8000), page };
  // Nobody can do anything about a report that does not arrive.
  apiRequest('/client-errors', { method: 'POST', auth: false, body }).catch(() => {});
}

/** Reports the errors that no part of the app handles. */
export function startErrorReports(): void {
  window.addEventListener('error', (event) => reportError(event.error ?? event.message));
  window.addEventListener('unhandledrejection', (event) => reportError(event.reason));
}

function describe(error: unknown): { message: string; stack?: string } {
  if (error instanceof Error) {
    return { message: `${error.name}: ${error.message}`, stack: error.stack };
  }
  try {
    return { message: String(error) || 'Unknown error' };
  } catch {
    // Anything can be thrown, even an object that cannot become a string.
    return { message: 'Unknown error' };
  }
}

/** Extensions and other scripts report their errors to the page as well. */
function isFromElsewhere(message: string, stack = ''): boolean {
  return (
    message.startsWith('Script error') ||
    message.startsWith('ResizeObserver loop') ||
    /\b[a-z-]+-extension:\/\//.test(stack)
  );
}
