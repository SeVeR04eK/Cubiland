import { useState } from 'react';

import { useTimeDecimals } from '@/features/settings';
import { formatTime } from '@/features/solving';
import { cx } from '@/shared/lib/cx';
import { formatMonth } from '@/shared/lib/formatDate';
import { LinkButton } from '@/shared/ui';

import type { MonthStatistics } from '../api/months';
import { compareMonths, monthsSummary } from '../lib/months';
import styles from './Months.module.css';

/** A year. The months before it are shown on request. */
const SHOWN = 12;

interface MonthsProps {
  /** Those with solves, the newest first. */
  months: MonthStatistics[];
  className?: string;
}

/** The mean of every month, to see a change that takes longer than the last solves. */
export function Months({ months, className }: MonthsProps) {
  const decimals = useTimeDecimals();
  const [showsAll, setShowsAll] = useState(false);
  const summary = monthsSummary(months);
  if (summary === null) return null;

  const shown = compareMonths(months).slice(0, showsAll ? undefined : SHOWN);
  const slowest = Math.max(...shown.map(({ mean_ms }) => mean_ms ?? 0));
  return (
    <section aria-labelledby="months" className={cx(styles.months, className)}>
      <h2 id="months" className={styles.heading}>
        Month by month
      </h2>
      <p className={styles.about}>{summary}</p>
      <table aria-labelledby="months" className={styles.table}>
        <thead>
          <tr>
            <th scope="col">Month</th>
            <th scope="col" className={styles.number}>
              Mean
            </th>
            <td className={styles.place} />
            <th scope="col" className={styles.number}>
              Change
            </th>
            <th scope="col" className={cx(styles.number, styles.largeOnly)}>
              Best
            </th>
            <th scope="col" className={styles.number}>
              Solves
            </th>
          </tr>
        </thead>
        <tbody>
          {shown.map(({ month, mean_ms, best_ms, solve_count, change }) => (
            <tr key={month}>
              <th scope="row" className={styles.month}>
                <span className={styles.largeOnly}>{formatMonth(month)}</span>
                <span className={styles.phoneOnly}>{formatMonth(month, 'short')}</span>
              </th>
              <td className={cx(styles.number, styles.mean)}>
                {mean_ms === null ? 'DNF' : formatTime(mean_ms, decimals)}
              </td>
              <td className={styles.place}>
                <span
                  className={styles.bar}
                  style={{ width: `${((mean_ms ?? 0) / slowest) * 100}%` }}
                />
              </td>
              <td className={styles.number}>{change !== undefined && <Change ms={change} />}</td>
              <td className={cx(styles.number, styles.largeOnly)}>
                {best_ms === null ? '' : formatTime(best_ms, decimals)}
              </td>
              <td className={styles.number}>{solve_count.toLocaleString('en-GB')}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {!showsAll && months.length > SHOWN && (
        <LinkButton className={styles.more} onClick={() => setShowsAll(true)}>
          Show all {months.length} months
        </LinkButton>
      )}
    </section>
  );
}

/** "0.23 slower", or "+0.23" where there is little room. */
function Change({ ms }: { ms: number }) {
  const time = formatTime(Math.abs(ms), useTimeDecimals());
  const isSlower = ms > 0;
  return (
    <>
      <span className={styles.largeOnly}>
        {time} {isSlower ? 'slower' : 'faster'}
      </span>
      <span className={styles.phoneOnly}>
        {isSlower ? '+' : '−'}
        {time}
      </span>
    </>
  );
}
