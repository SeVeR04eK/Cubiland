import { ApiError } from '@/services/api';

const NETWORK = 'The server could not be reached. Check your connection and try again.';
const RATE_LIMITED = 'Too many attempts. Wait a moment and try again.';
const UNAVAILABLE = 'The service is temporarily unavailable. Try again in a moment.';

function commonMessage(error: unknown): string | null {
  if (!(error instanceof ApiError)) return null;
  if (error.isNetworkError) return NETWORK;
  if (error.status === 429) return RATE_LIMITED;
  if (error.status === 503) return UNAVAILABLE;
  return null;
}

/**
 * Message for a failed sign-in. The backend answers 401 alike for a wrong
 * password, an unknown account and an unverified email, so the design's
 * message covers each without saying which applied.
 */
export function loginErrorMessage(error: unknown): string {
  return commonMessage(error) ?? 'Unable to sign in. Check your details and try again.';
}

/** Message for a failed registration; the account was not created. */
export function registrationErrorMessage(error: unknown): string {
  const common = commonMessage(error);
  if (common) return `${common} Your account was not created.`;
  return 'Review your details and try again. Already registered? Sign in or recover access.';
}
