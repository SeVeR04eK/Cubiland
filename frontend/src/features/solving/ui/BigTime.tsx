import type { CSSProperties } from 'react';

import { cx } from '@/shared/lib/cx';

import { clockParts, clockWidth } from '../lib/clockParts';
import styles from './BigTime.module.css';

interface BigTimeProps {
  /** Such as "58.41", "1:03.29+" or "DNF". */
  text: string;
  className?: string;
}

/** A time in the figures of the clock. One that is too long for its place is smaller. */
export function BigTime({ text, className }: BigTimeProps) {
  const { whole, fraction } = clockParts(text);
  return (
    <span
      className={cx(styles.place, className)}
      style={{ '--clock-width': clockWidth(text) } as CSSProperties}
    >
      <span className={styles.time}>
        {whole}
        <span className={styles.fraction}>{fraction}</span>
      </span>
    </span>
  );
}
