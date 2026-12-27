import { cx } from '@/shared/lib/cx';
import { TextLink } from '@/shared/ui';

import styles from './Months.module.css';

/** What stands in place of the months for someone without Premium. */
export function LockedMonths({ className }: { className?: string }) {
  return (
    <section aria-labelledby="months" className={cx(styles.months, className)}>
      <h2 id="months" className={styles.heading}>
        Month by month
      </h2>
      <p className={styles.about}>
        How your mean changes from one month to the next. This is part of{' '}
        <TextLink to="/premium">Premium</TextLink>.
      </p>
    </section>
  );
}
