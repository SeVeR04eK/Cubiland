import { describe, expect, it } from 'vitest';

import { validateRegistration } from './registrationValidation';

const valid = {
  username: 'speedy_01',
  display_name: '',
  password: 'correct-horse',
  confirm_password: 'correct-horse',
  email: 'cuber@example.com',
};

describe('validateRegistration', () => {
  it('accepts valid details with an empty display name', () => {
    expect(validateRegistration(valid)).toEqual({});
  });

  it('requires every mandatory field', () => {
    expect(
      validateRegistration({
        username: ' ',
        display_name: '',
        password: '',
        confirm_password: '',
        email: '',
      }),
    ).toEqual({
      username: 'Choose a username.',
      password: 'Choose a password.',
      confirm_password: 'Confirm your password.',
      email: 'Enter your email address.',
    });
  });

  it.each(['cuber', 'cuber@', 'cuber@example', 'a b@example.com'])(
    'rejects the email %j',
    (email) => {
      expect(validateRegistration({ ...valid, email }).email).toBe('Enter a valid email address.');
    },
  );

  it.each(['ab', 'a'.repeat(31), 'speedy-cuber', 'ñandú'])(
    'rejects the username %j',
    (username) => {
      expect(validateRegistration({ ...valid, username }).username).toBe(
        'Use 3 to 30 letters, digits or underscores.',
      );
    },
  );

  it('checks the password length', () => {
    const short = validateRegistration({ ...valid, password: 'short', confirm_password: 'short' });
    expect(short.password).toBe('Use at least 8 characters.');
    const long = 'x'.repeat(129);
    expect(
      validateRegistration({ ...valid, password: long, confirm_password: long }).password,
    ).toBe('Use at most 128 characters.');
  });

  it('requires the confirmation to match the password', () => {
    expect(
      validateRegistration({ ...valid, confirm_password: 'correct-horsE' }).confirm_password,
    ).toBe('Passwords do not match.');
  });

  it('limits the display name', () => {
    expect(validateRegistration({ ...valid, display_name: 'x'.repeat(129) }).display_name).toBe(
      'Use at most 128 characters.',
    );
  });
});
