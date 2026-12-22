import { Check, Timer, TriangleAlert } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Navigate, useLocation, useNavigate, useSearchParams } from 'react-router';

import { ApiError } from '@/services/api';
import { Button, ButtonLink, LoadingState } from '@/shared/ui';

import * as authApi from '../api/authApi';
import { verificationErrorMessage } from '../lib/authErrors';
import { AuthPage } from './AuthPage';
import { ResendVerificationForm } from './ResendVerificationForm';
import { VerificationCard, VerificationStatus } from './VerificationCard';
import styles from './VerificationCard.module.css';

/** Router state that replaces the token once it has been used. */
interface VerifiedLocationState {
  verified: true;
}

type VerifyState =
  { kind: 'verifying' } | { kind: 'rejected' } | { kind: 'failed'; message: string };

/** Landing page of the emailed link, /verify-email?token=… */
export function VerifyEmailPage() {
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token');

  if (token) return <VerifyLink key={token} token={token} />;
  if ((location.state as VerifiedLocationState | null)?.verified) return <EmailVerified />;
  // Opened without a link, so there is nothing to verify.
  return <Navigate to="/resend-verification" replace />;
}

function VerifyLink({ token }: { token: string }) {
  const navigate = useNavigate();
  const [state, setState] = useState<VerifyState>({ kind: 'verifying' });
  const started = useRef(false);
  const mounted = useRef(false);

  const verify = useCallback(async () => {
    try {
      await authApi.verifyEmail(token);
      // The user left meanwhile: do not pull them back here.
      if (!mounted.current) return;
      // A token works once: drop it from the address, so that a reload or
      // Back shows this result instead of a rejected link.
      const verified: VerifiedLocationState = { verified: true };
      await navigate('/verify-email', { replace: true, state: verified });
    } catch (error) {
      if (!mounted.current) return;
      const rejected = error instanceof ApiError && (error.status === 400 || error.status === 422);
      setState(
        rejected
          ? { kind: 'rejected' }
          : { kind: 'failed', message: verificationErrorMessage(error) },
      );
    }
  }, [navigate, token]);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  useEffect(() => {
    // StrictMode runs effects twice; a second request would find the token used.
    if (started.current) return;
    started.current = true;
    void verify();
  }, [verify]);

  if (state.kind === 'verifying') {
    return (
      <AuthPage title="Email verification" className={styles.page}>
        <LoadingState title="Email verification" description="Verifying your email…" />
      </AuthPage>
    );
  }

  if (state.kind === 'rejected') {
    return (
      <AuthPage
        title="Verification link expired"
        subtitle="Request a new link to verify your account."
        className={styles.page}
      >
        <VerificationCard
          icon={<Timer size={24} />}
          title="Request a new link"
          instructions="Request a new email and open the latest link to verify your account."
        >
          <ResendVerificationForm
            // The API rejects expired, replaced and used links alike, so
            // unlike the design do not claim the account is unverified.
            status={
              <VerificationStatus>This link has expired or was already used.</VerificationStatus>
            }
          />
        </VerificationCard>
      </AuthPage>
    );
  }

  return (
    <AuthPage title="Email verification" className={styles.page}>
      <VerificationCard
        icon={<TriangleAlert size={24} />}
        iconTone="error"
        title="Verification not confirmed"
        instructions="If you already opened the link, try checking again or request a new email."
      >
        <VerificationStatus tone="error" icon={<TriangleAlert aria-hidden="true" size={16} />}>
          {state.message}
        </VerificationStatus>
        <div className={styles.actions}>
          <Button
            fullWidth
            className={styles.action}
            onClick={() => {
              setState({ kind: 'verifying' });
              void verify();
            }}
          >
            Retry
          </Button>
          <ButtonLink to="/resend-verification" kind="outline" fullWidth className={styles.action}>
            Resend verification email
          </ButtonLink>
        </div>
        <p className={styles.hint}>Didn&apos;t receive the email? Check your spam folder.</p>
      </VerificationCard>
    </AuthPage>
  );
}

function EmailVerified() {
  return (
    <AuthPage
      title="Email verified"
      subtitle="Your Cubiland account is ready."
      className={styles.page}
    >
      <VerificationCard
        icon={<Check size={24} />}
        iconTone="success"
        title="Welcome to Cubiland"
        instructions="Continue to set up your profile and start learning."
      >
        <ButtonLink to="/" fullWidth className={styles.action}>
          Continue to Cubiland
        </ButtonLink>
        <p className={styles.hint}>Continue with the email address you used to register.</p>
      </VerificationCard>
    </AuthPage>
  );
}
