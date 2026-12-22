import { type FormEvent, useEffect, useId, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router';

import { ApiError } from '@/services/api';
import { useMounted } from '@/shared/lib/useMounted';
import { Button, ErrorState, LoadingState, PasswordField, TextField } from '@/shared/ui';

import * as authApi from '../api/authApi';
import type { RegistrationDetails } from '../api/types';
import { registrationErrorMessage } from '../lib/authErrors';
import {
  DISPLAY_NAME_MAX_LENGTH,
  PASSWORD_MAX_LENGTH,
  REGISTRATION_FIELDS,
  type RegistrationErrors,
  type RegistrationField,
  type RegistrationForm,
  validateRegistration,
} from '../lib/registrationValidation';
import styles from './AuthForm.module.css';
import { AuthPage } from './AuthPage';
import type { CheckEmailLocationState } from './CheckEmailPage';
import { ScrambleOfTheDay } from './ScrambleOfTheDay';

const EMPTY_FORM: RegistrationForm = {
  username: '',
  display_name: '',
  password: '',
  confirm_password: '',
  email: '',
};

type SubmitState =
  { kind: 'editing' } | { kind: 'submitting' } | { kind: 'failed'; message: string };

/** Field messages the backend returned with a 422, keyed by our field names. */
function serverFieldErrors(error: unknown): RegistrationErrors {
  if (!(error instanceof ApiError)) return {};
  const errors: RegistrationErrors = {};
  for (const field of REGISTRATION_FIELDS) {
    const message = error.fieldError(field);
    if (message) errors[field] = message;
  }
  return errors;
}

export function RegisterPage() {
  const navigate = useNavigate();
  const isMounted = useMounted();
  const [values, setValues] = useState(EMPTY_FORM);
  const [fieldErrors, setFieldErrors] = useState<RegistrationErrors>({});
  const [submit, setSubmit] = useState<SubmitState>({ kind: 'editing' });
  // A new object per request, so the effect below focuses once per
  // validation or return to the form, never while the user is typing.
  const [focusRequest, setFocusRequest] = useState<{ field: RegistrationField } | null>(null);

  const usernameRef = useRef<HTMLInputElement>(null);
  const displayNameRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const confirmPasswordRef = useRef<HTMLInputElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const titleId = useId();

  // Runs once the form is on screen again, e.g. after a server field error.
  useEffect(() => {
    if (!focusRequest) return;
    const inputs: Record<RegistrationField, HTMLInputElement | null> = {
      username: usernameRef.current,
      display_name: displayNameRef.current,
      password: passwordRef.current,
      confirm_password: confirmPasswordRef.current,
      email: emailRef.current,
    };
    inputs[focusRequest.field]?.focus();
  }, [focusRequest]);

  function showForm(errors: RegistrationErrors) {
    setSubmit({ kind: 'editing' });
    const first = REGISTRATION_FIELDS.find((field) => errors[field]);
    setFocusRequest({ field: first ?? 'username' });
  }

  function update(field: RegistrationField, value: string) {
    setValues((current) => ({ ...current, [field]: value }));
    setFieldErrors((current) => ({ ...current, [field]: undefined }));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const errors = validateRegistration(values);
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) {
      showForm(errors);
      return;
    }

    const displayName = values.display_name.trim();
    const details: RegistrationDetails = {
      email: values.email.trim(),
      username: values.username.trim(),
      password: values.password,
      ...(displayName ? { display_name: displayName } : {}),
    };

    setSubmit({ kind: 'submitting' });
    try {
      const account = await authApi.register(details);
      if (!isMounted()) return;
      const state: CheckEmailLocationState = { email: account.email };
      await navigate('/check-email', { state });
    } catch (error) {
      // Everything typed is kept, so the user can correct it and retry.
      const serverErrors = serverFieldErrors(error);
      if (Object.keys(serverErrors).length > 0) {
        setFieldErrors(serverErrors);
        showForm(serverErrors);
      } else {
        setSubmit({ kind: 'failed', message: registrationErrorMessage(error) });
      }
    }
  }

  // The design's state panels replace the form, one state at a time.
  let content;
  if (submit.kind === 'submitting') {
    content = <LoadingState title="Create an account" description="Creating your account…" />;
  } else if (submit.kind === 'failed') {
    const backToForm = () => showForm(fieldErrors);
    content = (
      <ErrorState
        variant="form"
        title="Create an account"
        message={submit.message}
        onRetry={backToForm}
      />
    );
  } else {
    content = (
      <section aria-labelledby={titleId} className={styles.card}>
        <h2 id={titleId}>Your account details</h2>

        <form className={styles.form} noValidate onSubmit={handleSubmit}>
          <TextField
            ref={usernameRef}
            label="Username"
            name="username"
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            placeholder="Enter your username"
            value={values.username}
            maxLength={30}
            error={fieldErrors.username}
            onChange={(event) => update('username', event.target.value)}
          />
          <TextField
            ref={displayNameRef}
            label="Display username"
            name="display_name"
            autoComplete="nickname"
            placeholder="Enter your display username"
            value={values.display_name}
            maxLength={DISPLAY_NAME_MAX_LENGTH}
            error={fieldErrors.display_name}
            onChange={(event) => update('display_name', event.target.value)}
          />
          <TextField
            ref={emailRef}
            label="Email address"
            name="email"
            type="email"
            autoComplete="email"
            autoCapitalize="none"
            spellCheck={false}
            placeholder="Enter your email address"
            value={values.email}
            maxLength={254}
            error={fieldErrors.email}
            onChange={(event) => update('email', event.target.value)}
          />
          <PasswordField
            ref={passwordRef}
            label="Password"
            name="password"
            autoComplete="new-password"
            placeholder="Enter your password"
            value={values.password}
            maxLength={PASSWORD_MAX_LENGTH}
            error={fieldErrors.password}
            onChange={(event) => update('password', event.target.value)}
          />
          <PasswordField
            ref={confirmPasswordRef}
            label="Confirm password"
            name="confirm_password"
            autoComplete="new-password"
            placeholder="Confirm your password"
            value={values.confirm_password}
            maxLength={PASSWORD_MAX_LENGTH}
            error={fieldErrors.confirm_password}
            onChange={(event) => update('confirm_password', event.target.value)}
          />
          <Button type="submit" fullWidth className={styles.submit}>
            Create account
          </Button>
        </form>

        <p className={styles.footer}>
          Already registered?
          <Link to="/login" className={styles.link}>
            Sign in
          </Link>
        </p>
      </section>
    );
  }

  return (
    <AuthPage
      title="Create an account"
      subtitle="Start learning and keep your progress in one place."
      className={styles.registerPage}
      aside={
        <ScrambleOfTheDay caption="Create an account to time it, save it and track every solve after." />
      }
    >
      {content}
    </AuthPage>
  );
}
