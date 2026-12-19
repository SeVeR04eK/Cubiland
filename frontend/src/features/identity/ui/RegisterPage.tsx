import { type FormEvent, useId, useRef, useState } from 'react';
import { Link } from 'react-router';

import { ApiError } from '@/services/api';
import { Button, ButtonLink, Card, StatusMessage, TextField } from '@/shared/ui';

import * as authApi from '../api/authApi';
import type { RegistrationDetails } from '../api/types';
import { registrationErrorMessage } from '../lib/authErrors';
import type { LoginLocationState } from '../lib/redirect';
import {
  DISPLAY_NAME_MAX_LENGTH,
  PASSWORD_MAX_LENGTH,
  type RegistrationErrors,
  type RegistrationField,
  validateRegistration,
} from '../lib/registrationValidation';
import styles from './AuthForm.module.css';

const FIELD_ORDER: RegistrationField[] = ['email', 'username', 'display_name', 'password'];

const EMPTY_FORM: Required<RegistrationDetails> = {
  email: '',
  username: '',
  display_name: '',
  password: '',
};

/** Field messages the backend returned with a 422, keyed by our field names. */
function serverFieldErrors(error: unknown): RegistrationErrors {
  if (!(error instanceof ApiError)) return {};
  const errors: RegistrationErrors = {};
  for (const field of FIELD_ORDER) {
    const message = error.fieldError(field);
    if (message) errors[field] = message;
  }
  return errors;
}

export function RegisterPage() {
  const [values, setValues] = useState(EMPTY_FORM);
  const [fieldErrors, setFieldErrors] = useState<RegistrationErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [registeredEmail, setRegisteredEmail] = useState<string | null>(null);

  const emailRef = useRef<HTMLInputElement>(null);
  const usernameRef = useRef<HTMLInputElement>(null);
  const displayNameRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const titleId = useId();

  function update(field: RegistrationField, value: string) {
    setValues((current) => ({ ...current, [field]: value }));
    setFieldErrors((current) => ({ ...current, [field]: undefined }));
  }

  function focusFirstError(errors: RegistrationErrors) {
    const inputs: Record<RegistrationField, HTMLInputElement | null> = {
      email: emailRef.current,
      username: usernameRef.current,
      display_name: displayNameRef.current,
      password: passwordRef.current,
    };
    const first = FIELD_ORDER.find((field) => errors[field]);
    if (first) inputs[first]?.focus();
    return first !== undefined;
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;

    const errors = validateRegistration(values);
    setFieldErrors(errors);
    setFormError(null);
    if (focusFirstError(errors)) return;

    const displayName = values.display_name.trim();
    const details: RegistrationDetails = {
      email: values.email.trim(),
      username: values.username.trim(),
      password: values.password,
      ...(displayName ? { display_name: displayName } : {}),
    };

    setSubmitting(true);
    try {
      const account = await authApi.register(details);
      setRegisteredEmail(account.email);
    } catch (error) {
      // Everything typed is kept, so the user can correct it and retry.
      const serverErrors = serverFieldErrors(error);
      setFieldErrors(serverErrors);
      setFormError(registrationErrorMessage(error));
      focusFirstError(serverErrors);
    } finally {
      setSubmitting(false);
    }
  }

  if (registeredEmail) {
    return <RegistrationSuccess email={registeredEmail} />;
  }

  return (
    <Card as="section" aria-labelledby={titleId}>
      <div className={styles.content}>
        <div className={styles.heading}>
          <h1 id={titleId} className={styles.title}>
            Create an account
          </h1>
          <p className={styles.subtitle}>Start learning and keep your progress in one place.</p>
        </div>

        <form className={styles.form} noValidate onSubmit={handleSubmit} aria-busy={submitting}>
          <TextField
            ref={emailRef}
            label="Email"
            name="email"
            type="email"
            autoComplete="email"
            autoCapitalize="none"
            spellCheck={false}
            placeholder="you@example.com"
            value={values.email}
            maxLength={254}
            error={fieldErrors.email}
            onChange={(event) => update('email', event.target.value)}
          />
          <TextField
            ref={usernameRef}
            label="Username"
            name="username"
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            placeholder="Choose a username"
            hint="3 to 30 letters, digits or underscores. You can sign in with it."
            value={values.username}
            maxLength={30}
            error={fieldErrors.username}
            onChange={(event) => update('username', event.target.value)}
          />
          <TextField
            ref={displayNameRef}
            label="Display name (optional)"
            name="display_name"
            autoComplete="nickname"
            placeholder="How others see you"
            hint="Defaults to your username."
            value={values.display_name}
            maxLength={DISPLAY_NAME_MAX_LENGTH}
            error={fieldErrors.display_name}
            onChange={(event) => update('display_name', event.target.value)}
          />
          <TextField
            ref={passwordRef}
            label="Password"
            name="password"
            type="password"
            autoComplete="new-password"
            placeholder="Choose a password"
            hint="At least 8 characters. Avoid common passwords."
            value={values.password}
            maxLength={PASSWORD_MAX_LENGTH}
            error={fieldErrors.password}
            onChange={(event) => update('password', event.target.value)}
          />

          {formError && <StatusMessage tone="error">{formError}</StatusMessage>}

          <div className={styles.actions}>
            <Button
              type="submit"
              fullWidth
              loading={submitting}
              loadingLabel="Creating your account…"
            >
              Create account
            </Button>
          </div>
        </form>

        <p className={styles.footer}>
          Already registered? <Link to="/login">Sign in</Link>
        </p>
      </div>
    </Card>
  );
}

type ResendState = 'idle' | 'sending' | 'sent' | 'failed';

/** Replaces the form once the account exists: it must be verified before signing in. */
function RegistrationSuccess({ email }: { email: string }) {
  const [resend, setResend] = useState<ResendState>('idle');
  const titleId = useId();

  async function handleResend() {
    setResend('sending');
    try {
      await authApi.resendVerification(email);
      setResend('sent');
    } catch {
      setResend('failed');
    }
  }

  return (
    <Card as="section" aria-labelledby={titleId}>
      <div className={styles.content}>
        <div className={styles.heading}>
          <h1 id={titleId} className={styles.title}>
            Check your email
          </h1>
          <StatusMessage tone="success">Your account has been created.</StatusMessage>
          <p className={styles.subtitle}>
            We sent a verification link to <strong>{email}</strong>. Open it to verify your email,
            then sign in.
          </p>
        </div>

        {resend === 'sent' && (
          <StatusMessage tone="success">We sent a new verification link.</StatusMessage>
        )}
        {resend === 'failed' && (
          <StatusMessage tone="error">
            The email could not be sent. Wait a moment and try again.
          </StatusMessage>
        )}

        <div className={styles.actions}>
          <ButtonLink
            to="/login"
            state={{ identifier: email } satisfies LoginLocationState}
            fullWidth
          >
            Go to sign in
          </ButtonLink>
          <Button
            kind="secondary"
            fullWidth
            loading={resend === 'sending'}
            loadingLabel="Sending…"
            onClick={handleResend}
          >
            Resend verification email
          </Button>
        </div>
      </div>
    </Card>
  );
}
