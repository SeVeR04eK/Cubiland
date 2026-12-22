import { Check, TriangleAlert } from 'lucide-react';
import type { ReactNode } from 'react';

import { cx } from '@/shared/lib/cx';

import styles from './StatusMessage.module.css';

export type StatusTone = 'error' | 'success';

export interface StatusMessageProps {
  tone: StatusTone;
  children: ReactNode;
  /** Frames the message and colours its text, as in the form feedback card. */
  boxed?: boolean;
  className?: string;
}

/**
 * Explicit result of an action: a coloured symbol plus text, so the state
 * never relies on colour alone. Errors are announced at once (role="alert"),
 * successes politely (role="status").
 */
export function StatusMessage({ tone, boxed = false, children, className }: StatusMessageProps) {
  const Icon = tone === 'error' ? TriangleAlert : Check;

  return (
    <p
      role={tone === 'error' ? 'alert' : 'status'}
      className={cx(styles.status, styles[tone], boxed && styles.boxed, className)}
    >
      <Icon aria-hidden="true" size={20} className={styles.icon} />
      <span>{children}</span>
    </p>
  );
}
