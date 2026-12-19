import { LoadingState } from '@/shared/ui';

import styles from './StatePage.module.css';

/** Full-page loading display, shown while a lazy route's code loads. */
export function PageLoading() {
  return (
    <main className={styles.page}>
      <LoadingState headingLevel={1} description="Loading the page…" />
    </main>
  );
}
