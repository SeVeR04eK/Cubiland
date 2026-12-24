import { describe, expect, it } from 'vitest';

import { validateRegistration } from './registrationValidation';

const valid = {
  username: 'speedy_01',
  email: 'cuber@example.com',
  password: 'correct-horse',
};

describe('validateRegistration', () => {
  it('accepts valid details', () => {
    expect(validateRegistration(valid)).toEqual({});
  });

  it('requires every field', () => {
    expect(validateRegistration({ username: ' ', email: '', password: '' })).toEqual({
      username: 'Choose a username.',
      email: 'Enter your email address.',
      password: 'Choose a password.',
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
    const short = validateRegistration({ ...valid, password: 'short' });
    expect(short.password).toBe('Use at least 8 characters.');
    const long = 'x'.repeat(129);
    expect(validateRegistration({ ...valid, password: long }).password).toBe(
      'Use at most 128 characters.',
    );
  });
});
