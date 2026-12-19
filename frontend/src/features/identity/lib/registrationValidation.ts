import type { RegistrationDetails } from '../api/types';

export type RegistrationField = 'email' | 'username' | 'display_name' | 'password';
export type RegistrationErrors = Partial<Record<RegistrationField, string>>;

// The backend's limits (identity RegisterRequest and the Username value
// object); checking them here saves a round trip for the common mistakes.
const USERNAME_PATTERN = /^[A-Za-z0-9_]{3,30}$/;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 128;
export const DISPLAY_NAME_MAX_LENGTH = 128;

export function validateRegistration(details: RegistrationDetails): RegistrationErrors {
  const errors: RegistrationErrors = {};
  const email = details.email.trim();
  const username = details.username.trim();

  if (!email) errors.email = 'Enter your email address.';
  else if (!EMAIL_PATTERN.test(email)) errors.email = 'Enter a valid email address.';

  if (!username) errors.username = 'Choose a username.';
  else if (!USERNAME_PATTERN.test(username)) {
    errors.username = 'Use 3 to 30 letters, digits or underscores.';
  }

  if ((details.display_name ?? '').trim().length > DISPLAY_NAME_MAX_LENGTH) {
    errors.display_name = `Use at most ${DISPLAY_NAME_MAX_LENGTH} characters.`;
  }

  if (!details.password) errors.password = 'Choose a password.';
  else if (details.password.length < PASSWORD_MIN_LENGTH) {
    errors.password = `Use at least ${PASSWORD_MIN_LENGTH} characters.`;
  } else if (details.password.length > PASSWORD_MAX_LENGTH) {
    errors.password = `Use at most ${PASSWORD_MAX_LENGTH} characters.`;
  }

  return errors;
}
