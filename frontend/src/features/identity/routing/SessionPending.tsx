import { LoadingState } from '@/shared/ui';

import styles from './SessionPending.module.css';

/** Shown by the guards if they render before the session is known. */
export function SessionPending() {
  return (
    <main className={styles.page}>
      <LoadingState headingLevel={1} title="Cubiland" description="Checking your session…" />
    </main>
  );
}
