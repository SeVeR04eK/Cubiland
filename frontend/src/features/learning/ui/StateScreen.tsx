import type { ReactNode } from 'react';

import styles from './Learning.module.css';

/** Stands in for a whole page while it loads or when it cannot be shown. */
export function StateScreen({ children }: { children: ReactNode }) {
  return <main className={styles.state}>{children}</main>;
}
