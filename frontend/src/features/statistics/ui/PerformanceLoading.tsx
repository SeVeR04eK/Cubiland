import { Trans } from '@lingui/react/macro';

import { Skeleton } from '@/shared/ui';

import times from './BestTimes.module.css';
import styles from './PerformancePage.module.css';

/** The page while its numbers load, with everything where it will stand. */
export function PerformanceLoading() {
  return (
    <main className={styles.page}>
      <p role="status" className="visually-hidden">
        <Trans>Loading your statistics</Trans>
      </p>
      <div data-ground="mat" className={styles.mat}>
        <div className={styles.about}>
          <Skeleton className={styles.titleShape} />
          <Skeleton className={styles.leadShape} />
        </div>
        <div className={styles.numbers}>
          <Skeleton className={styles.numberShape} />
          <Skeleton className={styles.numberShape} />
        </div>
        <Skeleton className={styles.chartShape} />
      </div>
      <div data-ground="sheet" className={styles.sheet}>
        <div>
          <Skeleton className={styles.headingShape} />
          <div className={times.rows}>
            {Array.from({ length: 7 }, (_, index) => (
              <div key={index} className={times.row}>
                <Skeleton width={48} />
                <Skeleton width={76} />
              </div>
            ))}
          </div>
        </div>
        <div className={styles.pilesShape}>
          <Skeleton className={styles.headingShape} />
        </div>
      </div>
    </main>
  );
}
