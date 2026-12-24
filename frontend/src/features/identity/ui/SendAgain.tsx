import { type ReactNode, useEffect, useState } from 'react';

import { useMounted } from '@/shared/lib/useMounted';
import { Button, StatusMessage } from '@/shared/ui';

import styles from './AuthForm.module.css';

/** Seconds before another email may be requested. */
export const RESEND_COOLDOWN_SECONDS = 60;

function formatCountdown(seconds: number): string {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

interface SendAgainProps {
  send: () => Promise<unknown>;
  onSent?: () => void;
  explain: (error: unknown) => string;
  /** The link to use another address. */
  children: ReactNode;
}

/** What to do when an email does not arrive. */
export function SendAgain({ send, onSent, explain, children }: SendAgainProps) {
  const isMounted = useMounted();
  const [secondsLeft, setSecondsLeft] = useState(RESEND_COOLDOWN_SECONDS);
  const [sending, setSending] = useState(false);
  const [failure, setFailure] = useState<string>();

  useEffect(() => {
    if (secondsLeft <= 0) return;
    const timer = setTimeout(() => setSecondsLeft((value) => value - 1), 1000);
    return () => clearTimeout(timer);
  }, [secondsLeft]);

  async function handleSend() {
    setFailure(undefined);
    setSending(true);
    try {
      await send();
      if (!isMounted()) return;
      setSecondsLeft(RESEND_COOLDOWN_SECONDS);
      onSent?.();
    } catch (error) {
      setFailure(explain(error));
    } finally {
      setSending(false);
    }
  }

  return (
    <>
      {failure && (
        <StatusMessage tone="error" boxed className={styles.alert}>
          {failure}
        </StatusMessage>
      )}
      <p className={styles.spam}>Nothing there? Look in your spam folder.</p>
      <div className={styles.again}>
        <Button
          disabled={secondsLeft > 0}
          loading={sending}
          loadingLabel="Sending"
          onClick={handleSend}
        >
          Send it again{secondsLeft > 0 && ` in ${formatCountdown(secondsLeft)}`}
        </Button>
        {children}
      </div>
    </>
  );
}
