import type { ReactNode } from 'react';

import { cx } from '@/shared/lib/cx';

import styles from './VerificationCard.module.css';

type Tone = 'link' | 'success' | 'error';

const ICON_TONES: Record<Tone, string | undefined> = {
  link: undefined,
  success: styles.iconSuccess,
  error: styles.iconError,
};

interface VerificationCardProps {
  icon: ReactNode;
  iconTone?: Tone;
  title: ReactNode;
  instructions: string;
  children: ReactNode;
}

/** The "Email verification card" shared by the auth-email-verification-* frames. */
export function VerificationCard({
  icon,
  iconTone = 'link',
  title,
  instructions,
  children,
}: VerificationCardProps) {
  return (
    <section className={styles.card}>
      <div className={styles.details}>
        <div className={cx(styles.icon, ICON_TONES[iconTone])} aria-hidden="true">
          {icon}
        </div>
        <div className={styles.text}>
          <h2 className={styles.title}>{title}</h2>
          <p className={styles.instructions}>{instructions}</p>
        </div>
      </div>
      {children}
    </section>
  );
}

interface VerificationStatusProps {
  tone?: 'success' | 'error';
  icon?: ReactNode;
  children: ReactNode;
}

/** One-line state of the verification. Errors are announced at once. */
export function VerificationStatus({ tone, icon, children }: VerificationStatusProps) {
  return (
    <p
      role={tone === 'error' ? 'alert' : 'status'}
      className={cx(
        styles.status,
        tone === 'success' && styles.statusSuccess,
        tone === 'error' && styles.statusError,
      )}
    >
      {icon}
      <span>{children}</span>
    </p>
  );
}
