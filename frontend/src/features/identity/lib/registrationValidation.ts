import { t } from '@lingui/core/macro';

export interface RegistrationForm {
  username: string;
  email: string;
  password: string;
}

export type RegistrationField = keyof RegistrationForm;
export type RegistrationErrors = Partial<Record<RegistrationField, string>>;

/** Field order of the design, used to focus the first invalid field. */
export const REGISTRATION_FIELDS: RegistrationField[] = ['username', 'email', 'password'];

// The backend's limits (identity RegisterRequest and the Username value
// object); checking them here saves a round trip for the common mistakes.
const USERNAME_PATTERN = /^[A-Za-z0-9_]{3,30}$/;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 128;
export const DISPLAY_NAME_MAX_LENGTH = 30;

export function validateUsername(value: string): string | undefined {
  const username = value.trim();
  if (!username) return t`Choose a username.`;
  if (!USERNAME_PATTERN.test(username)) return t`Use 3 to 30 letters, digits or underscores.`;
  return undefined;
}

export function validateEmail(value: string): string | undefined {
  const email = value.trim();
  if (!email) return t`Enter your email address.`;
  if (!EMAIL_PATTERN.test(email)) return t`Enter a valid email address.`;
  return undefined;
}

export function validateNewPassword(password: string): string | undefined {
  if (!password) return t`Choose a password.`;
  if (password.length < PASSWORD_MIN_LENGTH) {
    return t`Use at least ${PASSWORD_MIN_LENGTH} characters.`;
  }
  if (password.length > PASSWORD_MAX_LENGTH) {
    return t`Use at most ${PASSWORD_MAX_LENGTH} characters.`;
  }
  return undefined;
}

export function validateRegistration(form: RegistrationForm): RegistrationErrors {
  const errors: RegistrationErrors = {};

  const usernameError = validateUsername(form.username);
  if (usernameError) errors.username = usernameError;

  const passwordError = validateNewPassword(form.password);
  if (passwordError) errors.password = passwordError;

  const emailError = validateEmail(form.email);
  if (emailError) errors.email = emailError;

  return errors;
}
