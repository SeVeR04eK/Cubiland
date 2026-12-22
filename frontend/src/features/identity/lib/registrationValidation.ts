export interface RegistrationForm {
  username: string;
  display_name: string;
  password: string;
  confirm_password: string;
  email: string;
}

export type RegistrationField = keyof RegistrationForm;
export type RegistrationErrors = Partial<Record<RegistrationField, string>>;

/** Field order of the design, used to focus the first invalid field. */
export const REGISTRATION_FIELDS: RegistrationField[] = [
  'username',
  'display_name',
  'email',
  'password',
  'confirm_password',
];

// The backend's limits (identity RegisterRequest and the Username value
// object); checking them here saves a round trip for the common mistakes.
const USERNAME_PATTERN = /^[A-Za-z0-9_]{3,30}$/;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 128;
export const DISPLAY_NAME_MAX_LENGTH = 128;

export function validateEmail(value: string): string | undefined {
  const email = value.trim();
  if (!email) return 'Enter your email address.';
  if (!EMAIL_PATTERN.test(email)) return 'Enter a valid email address.';
  return undefined;
}

export function validateRegistration(form: RegistrationForm): RegistrationErrors {
  const errors: RegistrationErrors = {};
  const username = form.username.trim();

  if (!username) errors.username = 'Choose a username.';
  else if (!USERNAME_PATTERN.test(username)) {
    errors.username = 'Use 3 to 30 letters, digits or underscores.';
  }

  // Optional: the backend uses the username when it is left empty.
  if (form.display_name.trim().length > DISPLAY_NAME_MAX_LENGTH) {
    errors.display_name = `Use at most ${DISPLAY_NAME_MAX_LENGTH} characters.`;
  }

  if (!form.password) errors.password = 'Choose a password.';
  else if (form.password.length < PASSWORD_MIN_LENGTH) {
    errors.password = `Use at least ${PASSWORD_MIN_LENGTH} characters.`;
  } else if (form.password.length > PASSWORD_MAX_LENGTH) {
    errors.password = `Use at most ${PASSWORD_MAX_LENGTH} characters.`;
  }

  if (!form.confirm_password) errors.confirm_password = 'Confirm your password.';
  else if (form.confirm_password !== form.password) {
    errors.confirm_password = 'Passwords do not match.';
  }

  const emailError = validateEmail(form.email);
  if (emailError) errors.email = emailError;

  return errors;
}
