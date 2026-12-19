import { ApiError } from '@/services/api';

const NETWORK = 'The server could not be reached. Check your connection and try again.';
const RATE_LIMITED = 'Too many attempts. Wait a moment and try again.';
const UNAVAILABLE = 'The service is temporarily unavailable. Try again in a moment.';
const UNEXPECTED = 'Something went wrong. Try again.';

function commonMessage(error: unknown): string | null {
  if (!(error instanceof ApiError)) return UNEXPECTED;
  if (error.isNetworkError) return NETWORK;
  if (error.status === 429) return RATE_LIMITED;
  if (error.status === 503) return UNAVAILABLE;
  return null;
}

/**
 * Message for a failed sign-in. The backend answers 401 alike for a wrong
 * password, an unknown account and an unverified email, so the message
 * covers each without saying which applied.
 */
export function loginErrorMessage(error: unknown): string {
  const common = commonMessage(error);
  if (common) return common;
  const { status } = error as ApiError;
  if (status === 401) {
    return 'Unable to sign in. Check your details and try again. New accounts must verify their email first.';
  }
  if (status === 422) return 'Check your details and try again.';
  return UNEXPECTED;
}

/** Message for a failed registration. Field-level details are shown on the fields. */
export function registrationErrorMessage(error: unknown): string {
  const common = commonMessage(error);
  if (common) {
    return common === UNAVAILABLE || common === NETWORK
      ? `${common} Your account was not created.`
      : common;
  }
  const { status } = error as ApiError;
  if (status === 409) {
    return 'An account with this email or username already exists. Sign in or use another email and username.';
  }
  if (status === 422) {
    return 'Some details were not accepted. Check your email and username, and choose a less common password.';
  }
  return `${UNEXPECTED} Your account was not created.`;
}
