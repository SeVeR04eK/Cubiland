import { plural } from '@lingui/core/macro';
import { Trans } from '@lingui/react/macro';

import { cx } from '@/shared/lib/cx';

import type { StepStatistics } from '../api/steps';
import { StepBars } from './StepBars';
import styles from './StepTimes.module.css';

/** How long the steps of the newest solves took that were timed in steps. */
export function StepTimes({
  solve_count,
  steps,
  className,
}: StepStatistics & { className?: string }) {
  return (
    <section aria-labelledby="steps" className={cx(styles.steps, className)}>
      <h2 id="steps" className={styles.heading}>
        <Trans>How long each step takes</Trans>
      </h2>
      <p className={styles.about}>
        {plural(solve_count, {
          one: 'From the one solve that you timed in steps.',
          other: 'The means of the last # solves that you timed in steps.',
        })}
      </p>
      <StepBars
        times={steps.map(({ mean_ms }) => mean_ms)}
        bests={steps.map(({ best_ms }) => best_ms)}
      />
    </section>
  );
}
