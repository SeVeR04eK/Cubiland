import { Mail } from 'lucide-react';
import { useEffect, useId, useState } from 'react';
import { Link, Navigate, useLocation } from 'react-router';

import { cx } from '@/shared/lib/cx';
import { Button, ButtonLink } from '@/shared/ui';

import * as authApi from '../api/authApi';
import type { LoginLocationState } from '../lib/redirect';
import { AuthPage } from './AuthPage';
import styles from './CheckEmailPage.module.css';

/** Router state the registration screen passes to /check-email. */
export interface CheckEmailLocationState {
  email: string;
}

/** Seconds before another verification email may be requested. */
export const RESEND_COOLDOWN_SECONDS = 60;

type ResendState = 'pending' | 'sending' | 'resent' | 'failed';

function formatCountdown(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(rest).padStart(2, '0')}`;
}

function useCountdown(initialSeconds: number) {
  const [secondsLeft, setSecondsLeft] = useState(initialSeconds);

  useEffect(() => {
    if (secondsLeft <= 0) return;
    const timer = setTimeout(() => setSecondsLeft((value) => value - 1), 1000);
    return () => clearTimeout(timer);
  }, [secondsLeft]);

  return [secondsLeft, setSecondsLeft] as const;
}

const STATUS: Record<
  Exclude<ResendState, 'sending'>,
  { title: string; description: string; tone?: 'success' | 'error' }
> = {
  pending: {
    title: 'Pending verification',
    description: 'Your account is waiting for email verification.',
  },
  resent: {
    // The backend answers 204 alike whether or not it sent an email, so
    // that responses never reveal an account's state: claim no delivery.
    title: 'Request received',
    description:
      'If your account still needs verification, a new link is on its way. Use the most recent email.',
    tone: 'success',
  },
  failed: {
    title: 'Email could not be sent',
    description: 'Wait a moment and try again.',
    tone: 'error',
  },
};

/**
 * Shown after registration: a new account must verify its email before it
 * can sign in. Lets the user resend the link once a cooldown has passed.
 */
export function CheckEmailPage() {
  const location = useLocation();
  const email = (location.state as CheckEmailLocationState | null)?.email;
  const [resend, setResend] = useState<ResendState>('pending');
  const [secondsLeft, setSecondsLeft] = useCountdown(RESEND_COOLDOWN_SECONDS);
  const titleId = useId();

  // Reached without registering (e.g. typed in): nothing to verify.
  if (!email) return <Navigate to="/register" replace />;

  async function handleResend() {
    if (!email) return;
    setResend('sending');
    try {
      await authApi.resendVerification(email);
      setResend('resent');
      setSecondsLeft(RESEND_COOLDOWN_SECONDS);
    } catch {
      setResend('failed');
    }
  }

  const status = STATUS[resend === 'sending' ? 'pending' : resend];
  const loginState: LoginLocationState = { identifier: email };

  return (
    <AuthPage title="Check your email" subtitle="We've sent you a verification link.">
      <section aria-labelledby={titleId} className={styles.card}>
        <div className={styles.details}>
          <div className={styles.icon} aria-hidden="true">
            <Mail size={32} strokeWidth={1.5} />
          </div>
          <div className={styles.address}>
            <h2 id={titleId} className={styles.email}>
              {email}
            </h2>
            <p className={styles.instructions}>
              {resend === 'resent'
                ? 'Open the latest email and click the verification link to verify your account. Then return here to continue.'
                : 'Open the email and click the verification link to verify your account. Then return here to continue.'}
            </p>
          </div>
        </div>

        <div role="status" className={styles.status}>
          <p
            className={cx(
              styles.statusTitle,
              status.tone === 'success' && styles.statusSuccess,
              status.tone === 'error' && styles.statusError,
            )}
          >
            {status.title}
          </p>
          <p className={styles.statusDescription}>{status.description}</p>
        </div>

        <div className={styles.actions}>
          <ButtonLink to="/login" state={loginState} fullWidth className={styles.action}>
            I&apos;ve verified my email
          </ButtonLink>
          <Button
            kind="secondary"
            fullWidth
            className={styles.action}
            disabled={secondsLeft > 0}
            loading={resend === 'sending'}
            loadingLabel="Sending…"
            onClick={handleResend}
          >
            Resend verification email
          </Button>
          {secondsLeft > 0 && (
            <p className={styles.cooldown}>You can resend in {formatCountdown(secondsLeft)}</p>
          )}
        </div>

        <div className={styles.help}>
          <Link to="/register" className={styles.link}>
            Change email address
          </Link>
          <p className={styles.hint}>Didn&apos;t receive the email? Check your spam folder.</p>
        </div>
      </section>
    </AuthPage>
  );
}
