import { type FormEvent, useEffect, useId, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router';

import { ApiError } from '@/services/api';
import { Button, ButtonLink, ErrorState, LoadingState, SuccessState, TextField } from '@/shared/ui';

import * as authApi from '../api/authApi';
import { recoveryErrorMessage } from '../lib/authErrors';
import { validateEmail } from '../lib/registrationValidation';
import styles from './AuthForm.module.css';
import { AuthPage } from './AuthPage';

/** Router state the sign-in screen passes to /forgot-password. */
export interface ForgotPasswordLocationState {
  email?: string;
}

type SubmitState =
  | { kind: 'editing'; focus?: boolean }
  | { kind: 'submitting' }
  | { kind: 'sent' }
  | { kind: 'failed'; message: string };

/** Requests an emailed link to set a new password. */
export function ForgotPasswordPage() {
  const location = useLocation();
  const [email, setEmail] = useState(
    (location.state as ForgotPasswordLocationState | null)?.email ?? '',
  );
  const [fieldError, setFieldError] = useState<string>();
  const [submit, setSubmit] = useState<SubmitState>({ kind: 'editing' });
  const emailRef = useRef<HTMLInputElement>(null);
  const titleId = useId();

  // The form is new after a state card, or has an error to correct.
  useEffect(() => {
    if (submit.kind === 'editing' && submit.focus) emailRef.current?.focus();
  }, [submit]);

  function showForm(error?: string) {
    setFieldError(error);
    setSubmit({ kind: 'editing', focus: true });
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const invalid = validateEmail(email);
    if (invalid) {
      showForm(invalid);
      return;
    }

    setSubmit({ kind: 'submitting' });
    try {
      await authApi.requestPasswordReset(email.trim());
      setSubmit({ kind: 'sent' });
    } catch (error) {
      if (error instanceof ApiError && error.status === 422) {
        showForm('Enter a valid email address.');
      } else {
        setSubmit({ kind: 'failed', message: recoveryErrorMessage(error) });
      }
    }
  }

  let content;
  if (submit.kind === 'submitting') {
    content = <LoadingState title="Recover access" description="Starting account recovery…" />;
  } else if (submit.kind === 'failed') {
    content = (
      <ErrorState
        variant="form"
        title="Recover access"
        message={submit.message}
        onRetry={() => showForm()}
      />
    );
  } else if (submit.kind === 'sent') {
    content = (
      <SuccessState
        title="Check your email"
        // The API answers alike for every address: claim no delivery.
        message={`If ${email.trim()} belongs to an account, a link to set a new password is on its way.`}
        action={<ButtonLink to="/login">Back to sign in</ButtonLink>}
      />
    );
  } else {
    content = (
      <section aria-labelledby={titleId} className={styles.card}>
        <h2 id={titleId}>Find your account</h2>

        <form className={styles.form} noValidate onSubmit={handleSubmit}>
          <TextField
            ref={emailRef}
            label="Email address"
            name="email"
            type="email"
            autoComplete="email"
            autoCapitalize="none"
            spellCheck={false}
            placeholder="Enter your email address"
            value={email}
            maxLength={254}
            error={fieldError}
            onChange={(event) => {
              setEmail(event.target.value);
              setFieldError(undefined);
            }}
          />
          <Button type="submit" fullWidth className={styles.submit}>
            Request recovery
          </Button>
        </form>

        <p className={styles.footer}>
          <Link to="/login" className={styles.link}>
            Back to sign in
          </Link>
        </p>
      </section>
    );
  }

  return (
    <AuthPage
      title="Recover access"
      subtitle="Get back to your Cubiland account."
      className={styles.recoveryPage}
    >
      {content}
    </AuthPage>
  );
}
