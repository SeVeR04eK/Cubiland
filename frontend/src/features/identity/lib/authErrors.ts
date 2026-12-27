import { t } from '@lingui/core/macro';

import { ApiError } from '@/services/api';

const NETWORK = t`The server could not be reached. Check your connection and try again.`;
const RATE_LIMITED = t`Too many attempts. Wait a moment and try again.`;
const UNAVAILABLE = t`The service is temporarily unavailable. Try again in a moment.`;

/**
 * The backend refuses passwords that are common or were found in a data breach,
 * without saying which of the two it was.
 */
export const PASSWORD_REFUSED = t`This password is too common. Choose another.`;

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
  return commonMessage(error) ?? t`Unable to sign in. Check your details and try again.`;
}

const REGISTRATION_UNCONFIRMED = t`If a verification email from Cubiland arrives, your account was created: follow its link to finish.`;

/** Message for a failed registration. */
export function registrationErrorMessage(error: unknown): string {
  const common = commonMessage(error);
  // The backend saves the account before it sends the verification email,
  // so a 503 (or a response lost on the way) can follow a successful
  // registration. Never claim the account was not created in that case.
  if (common && error instanceof ApiError && (error.isNetworkError || error.status === 503)) {
    return `${common} ${REGISTRATION_UNCONFIRMED}`;
  }
  if (common) return common;
  return t`Review your details and try again. Already registered? Sign in instead.`;
}

/** Message for a verification that could not be completed; the link may still work. */
export function verificationErrorMessage(error: unknown): string {
  return commonMessage(error) ?? t`We couldn’t confirm your verification status.`;
}

/** Message for a verification email that could not be requested. */
export function resendErrorMessage(error: unknown): string {
  return commonMessage(error) ?? t`Email could not be sent. Wait a moment and try again.`;
}

/** Message for a change of the account that was not saved. */
export function accountErrorMessage(error: unknown): string {
  return commonMessage(error) ?? t`Your change could not be saved. Try again in a moment.`;
}

/** Message for a failed step of the password recovery. */
export function recoveryErrorMessage(error: unknown): string {
  return commonMessage(error) ?? t`Recovery could not be completed. Try again.`;
}
