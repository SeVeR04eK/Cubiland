import { t } from '@lingui/core/macro';
import { Trans } from '@lingui/react/macro';
import { type ReactNode, useEffect, useState } from 'react';

import { useMounted } from '@/shared/lib/useMounted';
import { Button, StatusMessage } from '@/shared/ui';

import styles from './AuthForm.module.css';

/** Seconds before another email may be requested. */
export const RESEND_COOLDOWN_SECONDS = 60;

const nextSendAt = () => Date.now() + RESEND_COOLDOWN_SECONDS * 1000;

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
  // A moment and not a counter, because a tab in the background is not on time.
  const [sendAt, setSendAt] = useState(nextSendAt);
  const [secondsLeft, setSecondsLeft] = useState(RESEND_COOLDOWN_SECONDS);
  const [sending, setSending] = useState(false);
  const [failure, setFailure] = useState<string>();

  useEffect(() => {
    const timer = setInterval(() => {
      const seconds = Math.ceil((sendAt - Date.now()) / 1000);
      setSecondsLeft(Math.max(seconds, 0));
      if (seconds <= 0) clearInterval(timer);
    }, 1000);
    return () => clearInterval(timer);
  }, [sendAt]);

  async function handleSend() {
    setFailure(undefined);
    setSending(true);
    try {
      await send();
      if (!isMounted()) return;
      setSendAt(nextSendAt());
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
      <p className={styles.spam}>
        <Trans>Nothing there? Look in your spam folder.</Trans>
      </p>
      <div className={styles.again}>
        <Button
          disabled={secondsLeft > 0}
          loading={sending}
          loadingLabel={t`Sending`}
          onClick={handleSend}
        >
          {secondsLeft > 0 ? t`Send it again in ${formatCountdown(secondsLeft)}` : t`Send it again`}
        </Button>
        {children}
      </div>
    </>
  );
}
