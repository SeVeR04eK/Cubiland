import { type FormEvent, type ReactNode, useRef, useState } from 'react';
import { useNavigate } from 'react-router';

import { ApiError } from '@/services/api';
import { useMounted } from '@/shared/lib/useMounted';
import { Button, ButtonLink, TextField } from '@/shared/ui';

import * as authApi from '../api/authApi';
import { resendErrorMessage } from '../lib/authErrors';
import { validateEmail } from '../lib/registrationValidation';
import type { CheckEmailLocationState } from './CheckEmailPage';
import { VerificationStatus } from './VerificationCard';
import styles from './VerificationCard.module.css';

interface ResendVerificationFormProps {
  initialEmail?: string;
  /** Shown above the field until a request fails. */
  status?: ReactNode;
}

/**
 * Requests a new verification link and continues on /check-email. It asks
 * for the address, which an emailed link does not carry.
 */
export function ResendVerificationForm({ initialEmail = '', status }: ResendVerificationFormProps) {
  const navigate = useNavigate();
  const isMounted = useMounted();
  const [email, setEmail] = useState(initialEmail);
  const [fieldError, setFieldError] = useState<string>();
  const [failure, setFailure] = useState<string>();
  const [sending, setSending] = useState(false);
  const emailRef = useRef<HTMLInputElement>(null);

  function rejectEmail(message: string) {
    setFieldError(message);
    emailRef.current?.focus();
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (sending) return;
    const invalid = validateEmail(email);
    if (invalid) {
      rejectEmail(invalid);
      return;
    }

    const address = email.trim();
    setFailure(undefined);
    setSending(true);
    try {
      await authApi.resendVerification(address);
      // Back to sign in stays available while sending.
      if (!isMounted()) return;
      const state: CheckEmailLocationState = { email: address, resent: true };
      await navigate('/check-email', { state });
    } catch (error) {
      setSending(false);
      if (error instanceof ApiError && error.status === 422) {
        rejectEmail('Enter a valid email address.');
      } else {
        setFailure(resendErrorMessage(error));
      }
    }
  }

  return (
    <form className={styles.form} noValidate onSubmit={handleSubmit}>
      {failure ? <VerificationStatus tone="error">{failure}</VerificationStatus> : status}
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
      <div className={styles.actions}>
        <Button
          type="submit"
          fullWidth
          className={styles.action}
          loading={sending}
          loadingLabel="Sending…"
        >
          Resend verification email
        </Button>
        <ButtonLink to="/login" kind="outline" fullWidth className={styles.action}>
          Back to sign in
        </ButtonLink>
      </div>
      <p className={styles.hint}>Didn&apos;t receive the email? Check your spam folder.</p>
    </form>
  );
}
