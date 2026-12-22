import { Mail } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, Navigate, useLocation } from 'react-router';

import { Button, ButtonLink } from '@/shared/ui';

import * as authApi from '../api/authApi';
import { resendErrorMessage } from '../lib/authErrors';
import type { LoginLocationState } from '../lib/redirect';
import { AuthPage } from './AuthPage';
import { VerificationCard, VerificationStatus } from './VerificationCard';
import styles from './VerificationCard.module.css';

/** Router state passed to /check-email. */
export interface CheckEmailLocationState {
  email: string;
  /** The link was requested again, rather than sent by registering. */
  resent?: boolean;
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
  Exclude<ResendState, 'sending' | 'failed'>,
  { message: string; tone?: 'success' | 'error' }
> = {
  pending: { message: 'Pending verification' },
  // The backend answers 204 alike whether or not it sent an email, so that
  // responses never reveal an account's state: claim no delivery, unlike the
  // design's "Email successfully resent".
  resent: { message: 'New link requested', tone: 'success' },
};

/**
 * Shown after registering or requesting a new link: an account must verify
 * its email before it can sign in. Lets the user resend the link once a cooldown has passed.
 */
export function CheckEmailPage() {
  const location = useLocation();
  const state = location.state as CheckEmailLocationState | null;
  const email = state?.email;
  const [resend, setResend] = useState<ResendState>(state?.resent ? 'resent' : 'pending');
  const [failure, setFailure] = useState('');
  const [secondsLeft, setSecondsLeft] = useCountdown(RESEND_COOLDOWN_SECONDS);

  // Reached without registering (e.g. typed in): nothing to verify.
  if (!email) return <Navigate to="/register" replace />;

  async function handleResend() {
    if (!email) return;
    setResend('sending');
    try {
      await authApi.resendVerification(email);
      setResend('resent');
      setSecondsLeft(RESEND_COOLDOWN_SECONDS);
    } catch (error) {
      setFailure(resendErrorMessage(error));
      setResend('failed');
    }
  }

  const status =
    resend === 'failed'
      ? { message: failure, tone: 'error' as const }
      : STATUS[resend === 'sending' ? 'pending' : resend];
  const loginState: LoginLocationState = { identifier: email };

  return (
    <AuthPage
      title="Check your email"
      subtitle="Look for a verification link in your inbox."
      className={styles.page}
    >
      <VerificationCard
        icon={<Mail size={28} strokeWidth={1.7} />}
        title={email}
        instructions={
          resend === 'resent'
            ? 'Use the link in the most recent email, then return here to continue.'
            : 'Open the email and follow the link. Then return here to continue.'
        }
      >
        <VerificationStatus tone={status.tone}>{status.message}</VerificationStatus>

        <div className={styles.actions}>
          <ButtonLink to="/login" state={loginState} fullWidth className={styles.action}>
            I&apos;ve verified my email
          </ButtonLink>
          <Button
            kind="outline"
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
      </VerificationCard>
    </AuthPage>
  );
}
