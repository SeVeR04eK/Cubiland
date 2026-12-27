import { t } from '@lingui/core/macro';

import { BareLayout } from '../layout/BareLayout';
import styles from './PageLoading.module.css';

interface PageLoadingProps {
  description?: string;
}

/** Shown while a lazy route's code or the session loads. */
export function PageLoading({ description = t`Loading the page` }: PageLoadingProps) {
  return (
    <BareLayout>
      <main data-ground="mat" className={styles.page}>
        <h1 className="visually-hidden">Cubiland</h1>
        <p role="status" className={styles.text}>
          {description}
        </p>
      </main>
    </BareLayout>
  );
}
