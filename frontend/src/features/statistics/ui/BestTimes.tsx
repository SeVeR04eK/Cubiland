import { plural, t } from '@lingui/core/macro';
import { Trans } from '@lingui/react/macro';
import { Link } from 'react-router';

import { useTimeDecimals } from '@/features/settings';
import {
  formatAverage,
  type Metric,
  METRICS,
  type StatisticsTimes,
  toAverage,
} from '@/features/solving';
import { formatLongDay, formatRecentDay, isToday } from '@/shared/lib/formatDate';
import { numberWordCapital } from '@/shared/lib/numberWords';
import { TextLink } from '@/shared/ui';

import styles from './BestTimes.module.css';

interface BestTimesProps {
  title: string;
  metrics: StatisticsTimes['metrics'];
  /** The solves of the session, or of the one that has the most. */
  solveCount: number;
  bestSolveId: string | undefined;
  /** Keeps the chosen session in the address. */
  search: string;
}

interface Row {
  metric: Metric;
  label: string;
  /** How many solves it takes. */
  solves: number;
  best: StatisticsTimes['metrics'][number]['best'];
  current: StatisticsTimes['metrics'][number]['current'];
  /** Where its solves are. */
  to: string;
  /** How many solves are missing, without a best. */
  missing: number;
}

function rowsOf({ metrics, solveCount, bestSolveId, search }: BestTimesProps): Row[] {
  return METRICS.map(({ metric, label, solves }) => {
    const values = metrics.find((item) => item.metric === metric);
    return {
      metric,
      label,
      solves,
      best: values?.best ?? null,
      current: values?.current ?? null,
      to:
        metric === 'SINGLE'
          ? `/statistics/history${bestSolveId ? `/${bestSolveId}` : ''}${search}`
          : `/statistics/${metric.toLowerCase()}${search}`,
      missing: Math.max(1, solves - solveCount),
    };
  });
}

/** The fastest solve and the best averages, each with a way to its solves. */
export function BestTimes(props: BestTimesProps) {
  const decimals = useTimeDecimals();
  return (
    <section aria-labelledby="best-times" className={styles.times}>
      <h2 id="best-times" className={styles.heading}>
        {props.title}
      </h2>
      <ul className={styles.rows}>
        {rowsOf(props).map(({ metric, label, best, current, to, missing }) => (
          <li key={metric} className={styles.row}>
            <span className={styles.label}>{label}</span>
            {best ? (
              <>
                <span className={styles.time}>{formatAverage(toAverage(best), decimals)}</span>
                <time dateTime={best.last_solved_at} className={styles.quiet}>
                  {isToday(best.last_solved_at) ? (
                    t`Today`
                  ) : (
                    <>
                      <span className={styles.largeOnly}>{formatLongDay(best.last_solved_at)}</span>
                      <span className={styles.phoneOnly}>
                        {formatRecentDay(best.last_solved_at)}
                      </span>
                    </>
                  )}
                </time>
                <span className={styles.now}>
                  {current && (
                    <>
                      <Trans>now {formatAverage(toAverage(current), decimals)}</Trans>
                    </>
                  )}
                </span>
                <TextLink to={to} className={styles.link}>
                  <span className={styles.largeOnly}>
                    {metric === 'SINGLE' ? t`See solve` : t`See solves`}
                  </span>
                  <span className={styles.phoneOnly}>
                    {metric === 'SINGLE' ? t`Solve` : t`Solves`}
                  </span>
                  <span className="visually-hidden">
                    {' '}
                    <Trans>of the best {label}</Trans>
                  </span>
                </TextLink>
              </>
            ) : (
              <span className={styles.missing}>
                {plural(missing, { one: '# more solve to go', other: '# more solves to go' })}
              </span>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Up to this many solves, a sticker stands for each. */
const MOST_STICKERS = 25;

/** The same while there are few solves: each one that is missing is a grey sticker. */
export function FirstTimes(props: BestTimesProps) {
  const decimals = useTimeDecimals();
  return (
    <section aria-labelledby="best-times">
      <h2 id="best-times" className={styles.heading}>
        {props.title}
      </h2>
      <ul className={styles.rows}>
        {rowsOf(props).map(({ metric, label, solves, best, to, missing }) => {
          const more = plural(missing, { one: 'one more solve', other: '# more solves' });
          return (
            <li key={metric} className={styles.firstRow}>
              <span className={styles.label}>{label}</span>
              {best ? (
                <>
                  <span className={styles.time}>{formatAverage(toAverage(best), decimals)}</span>
                  {/* The whole row leads to the solves. */}
                  <Link to={to} className={styles.rowLink}>
                    {solves === 1
                      ? best.is_dnf
                        ? t`No solve with a time yet`
                        : t`Your fastest solve`
                      : plural(solves, {
                          one: `${numberWordCapital(solves)} solve in a row`,
                          other: `${numberWordCapital(solves)} solves in a row`,
                        })}
                  </Link>
                </>
              ) : solves <= MOST_STICKERS ? (
                <>
                  <span aria-hidden="true" className={styles.stickers}>
                    {Array.from({ length: solves }, (_, index) => (
                      <span
                        key={index}
                        className={index < solves - missing ? styles.done : styles.open}
                      />
                    ))}
                  </span>
                  <span className={styles.more}>{more}</span>
                </>
              ) : (
                <span className={styles.missing}>{more}</span>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
