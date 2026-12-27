import { t } from '@lingui/core/macro';

import { Skeleton } from '@/shared/ui';

import lastSolves from './LastSolves.module.css';
import { NextStepLoading } from './NextStep';
import numbers from './Numbers.module.css';
import styles from './OverviewPage.module.css';

/** The page while it loads, with everything where it will stand. */
export function OverviewLoading() {
  return (
    <main className={styles.page}>
      <NextStepLoading label={t`Loading your overview`} />
      <div data-ground="sheet" className={styles.sheet}>
        <div className={styles.columns}>
          <div>
            <Skeleton className={styles.headingShape} />
            <Skeleton className={lastSolves.chartShape} />
          </div>
          <div>
            <Skeleton className={styles.headingShape} />
            <div className={numbers.rows}>
              {Array.from({ length: 4 }, (_, index) => (
                <div key={index} className={numbers.row}>
                  <Skeleton width={132} />
                  <Skeleton width={72} />
                </div>
              ))}
              <div className={`${numbers.row} ${numbers.largeOnly}`}>
                <Skeleton width={132} />
                <Skeleton width={72} />
              </div>
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}
