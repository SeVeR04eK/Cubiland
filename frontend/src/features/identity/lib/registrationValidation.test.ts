import { describe, expect, it } from 'vitest';

import { validateRegistration } from './registrationValidation';

const valid = {
  email: 'cuber@example.com',
  username: 'speedy_01',
  password: 'correct-horse',
  display_name: '',
};

describe('validateRegistration', () => {
  it('accepts valid details', () => {
    expect(validateRegistration(valid)).toEqual({});
  });

  it('requires every mandatory field', () => {
    expect(validateRegistration({ email: '', username: ' ', password: '' })).toEqual({
      email: 'Enter your email address.',
      username: 'Choose a username.',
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
    expect(validateRegistration({ ...valid, password: 'short' }).password).toBe(
      'Use at least 8 characters.',
    );
    expect(validateRegistration({ ...valid, password: 'x'.repeat(129) }).password).toBe(
      'Use at most 128 characters.',
    );
  });

  it('limits the display name', () => {
    expect(validateRegistration({ ...valid, display_name: 'x'.repeat(129) }).display_name).toBe(
      'Use at most 128 characters.',
    );
  });
});
