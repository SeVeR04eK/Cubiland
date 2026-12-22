import { LoadingState } from '@/shared/ui';

import styles from './StatePage.module.css';

interface PageLoadingProps {
  description?: string;
}

/** Full-page loading display, shown while a lazy route's code or the session loads. */
export function PageLoading({ description = 'Loading the page…' }: PageLoadingProps) {
  return (
    <main className={styles.page}>
      <LoadingState headingLevel={1} title="Cubiland" description={description} />
    </main>
  );
}
