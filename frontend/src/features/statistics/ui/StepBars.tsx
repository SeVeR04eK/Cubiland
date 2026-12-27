import { Trans } from '@lingui/react/macro';

import { useTimeDecimals } from '@/features/settings';
import { formatTime, stepNames } from '@/features/solving';
import { cx } from '@/shared/lib/cx';

import styles from './StepBars.module.css';

interface StepBarsProps {
  /** How long each step took, in the order of the solve. */
  times: number[];
  /** The fastest time of each, if these are means. */
  bests?: number[];
}

/** How the steps share the time of a solve. The longest one has the longest bar. */
export function StepBars({ times, bests }: StepBarsProps) {
  const decimals = useTimeDecimals();
  const total = times.reduce((sum, time) => sum + time, 0);
  const longest = Math.max(...times);
  const part = (time: number, of: number) => Math.round((of && time / of) * 100);

  return (
    <ul className={cx(styles.steps, bests && styles.withBests)}>
      {stepNames(times.length).map((name, index) => {
        const time = times[index]!;
        const best = bests?.[index];
        return (
          <li key={name} className={styles.step}>
            <span className={styles.name}>{name}</span>
            <span className={styles.time}>{formatTime(time, decimals)}</span>
            <span className={styles.place}>
              <span className={styles.bar} style={{ width: `${part(time, longest)}%` }} />
            </span>
            <span className={styles.quiet}>{part(time, total)}%</span>
            {best !== undefined && (
              <span className={cx(styles.quiet, styles.best)}>
                <Trans>best {formatTime(best, decimals)}</Trans>
              </span>
            )}
          </li>
        );
      })}
    </ul>
  );
}
