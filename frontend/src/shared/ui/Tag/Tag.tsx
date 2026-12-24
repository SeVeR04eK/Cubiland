import type { ReactNode } from 'react';

import { cx } from '@/shared/lib/cx';

import styles from './Tag.module.css';

/** Yellow label for a record, such as "PB" or "New today". */
export function RecordTag({ children, className }: { children: ReactNode; className?: string }) {
  return <span className={cx(styles.record, className)}>{children}</span>;
}
