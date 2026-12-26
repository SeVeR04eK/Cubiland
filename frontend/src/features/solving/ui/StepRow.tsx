import type { Decimals } from '../lib/formatTime';
import { formatTime } from '../lib/formatTime';
import { stepNames } from '../lib/steps';
import styles from './StepRow.module.css';

interface StepRowProps {
  /** How many steps the solve has. */
  count: number;
  /** How long those that are finished took. */
  times: number[];
  decimals: Decimals;
}

/** The steps of a solve below its time. During the solve the times come one by one. */
export function StepRow({ count, times, decimals }: StepRowProps) {
  return (
    <ol className={styles.steps}>
      {stepNames(count).map((name, index) => {
        const time = times[index];
        return (
          <li key={name} aria-current={index === times.length ? 'step' : undefined}>
            <span className={styles.name}>{name}</span>{' '}
            <span className={styles.time}>{time !== undefined && formatTime(time, decimals)}</span>
          </li>
        );
      })}
    </ol>
  );
}
