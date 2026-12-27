import { formatNumber } from '@/shared/i18n';
import { t } from '@lingui/core/macro';
import { Trans } from '@lingui/react/macro';
import type { ReactNode } from 'react';

import { useTimeDecimals } from '@/features/settings';
import { DNF, formatAverage, toAverage } from '@/features/solving';
import { cx } from '@/shared/lib/cx';
import { isToday } from '@/shared/lib/formatDate';
import { puzzleName, USUAL_PUZZLE } from '@/shared/lib/puzzles';
import { RecordTag } from '@/shared/ui';

import type { Overview } from '../model/useOverview';
import styles from './Numbers.module.css';

interface NumbersProps extends Pick<Overview, 'puzzle' | 'times' | 'solvesToday' | 'streak'> {
  /** Whether there are no solves yet, and so nothing to count. */
  isFirstDay: boolean;
}

/** The best of all sessions with a cube, and what the user has done today. */
export function Numbers({ isFirstDay, puzzle, times, solvesToday, streak }: NumbersProps) {
  const decimals = useTimeDecimals();
  const bestOf = (name: string) => times?.metrics.find(({ metric }) => metric === name)?.best;
  const single = bestOf('SINGLE');

  /** Without a value, it says when there will be one. */
  const average = (metric: string, solves: number) => {
    const best = toAverage(bestOf(metric));
    if (best !== null) return <Value>{formatAverage(best, decimals)}</Value>;
    return <Value isQuiet>{times ? t`after ${solves} solves` : '–'}</Value>;
  };

  return (
    <section aria-labelledby="your-numbers" className={cx(isFirstDay && styles.isFirstDay)}>
      <h2 id="your-numbers" className={styles.heading}>
        {puzzle === USUAL_PUZZLE ? t`Your numbers` : t`Your ${puzzleName(puzzle)} numbers`}
      </h2>
      <dl className={styles.rows}>
        <Row name={t`Best single`}>
          {single && single.time_ms !== null && toAverage(single) !== DNF ? (
            <>
              {isToday(single.last_solved_at) && (
                <RecordTag>
                  <Trans>New today</Trans>
                </RecordTag>
              )}
              <Value>{formatAverage(single.time_ms, decimals)}</Value>
            </>
          ) : (
            <Value isQuiet>–</Value>
          )}
        </Row>
        <Row name={t`Best average of 5`}>{average('AO5', 5)}</Row>
        <Row name={t`Best average of 12`}>{average('AO12', 12)}</Row>
        {!isFirstDay && (
          <Row name={t`Solves today`}>
            <Value isQuiet={solvesToday === undefined}>
              {solvesToday === undefined ? '–' : formatNumber(solvesToday)}
            </Value>
          </Row>
        )}
        {!(isFirstDay && !streak?.day_count) && (
          <Row name={t`Days in a row`} className={styles.largeOnly}>
            <Value isQuiet={!streak}>{streak ? formatNumber(streak.day_count) : '–'}</Value>
          </Row>
        )}
      </dl>
    </section>
  );
}

function Row({
  name,
  className,
  children,
}: {
  name: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={cx(styles.row, className)}>
      <dt>{name}</dt>
      <dd className={styles.values}>{children}</dd>
    </div>
  );
}

function Value({ isQuiet = false, children }: { isQuiet?: boolean; children: ReactNode }) {
  return <span className={isQuiet ? styles.quiet : styles.value}>{children}</span>;
}
