import { plural, t } from '@lingui/core/macro';
import { Trans } from '@lingui/react/macro';
import type { CSSProperties } from 'react';

import { useTimeDecimals } from '@/features/settings';
import {
  type Decimals,
  DNF,
  formatAverage,
  LATEST_SOLVES,
  type Solve,
  SolveLink,
  sourceSearch,
} from '@/features/solving';
import { cx } from '@/shared/lib/cx';
import { type Puzzle, puzzleName, USUAL_PUZZLE } from '@/shared/lib/puzzles';
import { TextLink } from '@/shared/ui';

import { type LastSolves as Chart, lastSolvesOf } from '../lib/lastSolves';
import styles from './LastSolves.module.css';

const TEN_MINUTES = 600_000;

/** Short enough for its column: hundredths at most, and none of a very long solve. */
function shortTime(ms: number, decimals: Decimals): string {
  return formatAverage(ms, ms !== DNF && ms >= TEN_MINUTES ? 0 : decimals === 0 ? 0 : 2);
}

interface LastSolvesProps {
  /** Newest first; undefined when they could not be loaded. */
  solves: Solve[] | undefined;
  puzzle: Puzzle;
}

/** The solves of the last average of 12 beside each other, faster ones lower. */
export function LastSolves({ solves: latest, puzzle }: LastSolvesProps) {
  const decimals = useTimeDecimals();
  if (!latest) {
    return (
      <section aria-labelledby="last-solves">
        <Head title={titleOf(null, puzzle)} puzzle={puzzle} />
        <p className={styles.failure}>
          <Trans>Your last solves could not be loaded.</Trans>
        </p>
      </section>
    );
  }

  const chart = lastSolvesOf(latest);
  const count = latest.length;
  return (
    <section aria-labelledby="last-solves">
      <Head title={titleOf(count, puzzle)} puzzle={puzzle} />
      <div className={styles.chart}>
        <Lines chart={chart} />
        <ol aria-labelledby="last-solves" className={styles.solves}>
          {chart.solves.map(({ id, result, isBest, height }) => (
            <li
              key={id}
              className={cx(isBest && styles.best, height === null && styles.dnf)}
              style={{ '--height': height ?? 0 } as CSSProperties}
            >
              {height === null ? (
                <svg viewBox="-6.25 -6.25 12.5 12.5" aria-hidden="true" className={styles.cross}>
                  <path d="M-5 -5l10 10m0 -10l-10 10" />
                </svg>
              ) : (
                <span aria-hidden="true" className={styles.sticker} />
              )}
              <span className={styles.time}>
                <SolveLink solveId={id} source={puzzle}>
                  {shortTime(result, decimals)}
                  {isBest && (
                    <span className="visually-hidden">
                      <Trans>, the best</Trans>
                    </span>
                  )}
                </SolveLink>
              </span>
            </li>
          ))}
        </ol>
      </div>
      <Note count={count} average={chart.average} decimals={decimals} />
    </section>
  );
}

/** Without a number while the solves load. */
function titleOf(count: number | null, puzzle: Puzzle): string {
  const cube = puzzleName(puzzle);
  if (puzzle === USUAL_PUZZLE) {
    if (count === null) return t`Last solves`;
    return plural(count, { one: 'Your last solve', other: 'Last # solves' });
  }
  if (count === null) return t`Last solves with the ${cube}`;
  return plural(count, {
    one: `Your last solve with the ${cube}`,
    other: `Last # solves with the ${cube}`,
  });
}

function Head({ title, puzzle }: { title: string; puzzle: Puzzle }) {
  return (
    <div className={styles.head}>
      <h2 id="last-solves" className={styles.heading}>
        {title}
      </h2>
      <TextLink to={`/statistics/history${sourceSearch(puzzle)}`} className={styles.history}>
        <span className={styles.largeOnly}>
          <Trans>Solve history</Trans>
        </span>
        <span className={styles.phoneOnly}>
          <Trans>History</Trans>
        </span>
      </TextLink>
    </div>
  );
}

/** The solves in their order, with a gap for a DNF, and the average across them. */
function Lines({ chart: { solves, averageHeight } }: { chart: Chart }) {
  let path = '';
  solves.forEach(({ height }, index) => {
    if (height === null) return;
    const continues = (solves[index - 1]?.height ?? null) !== null;
    path += `${continues ? 'L' : 'M'}${index + 0.5} ${height.toFixed(4)}`;
  });

  return (
    <svg
      viewBox={`0 0 ${LATEST_SOLVES} 1`}
      preserveAspectRatio="none"
      aria-hidden="true"
      className={styles.lines}
    >
      {averageHeight !== null && (
        <path d={`M0 ${averageHeight}H${LATEST_SOLVES}`} className={styles.average} />
      )}
      <path d={path} className={styles.line} />
    </svg>
  );
}

function Note({
  count,
  average,
  decimals,
}: {
  count: number;
  average: number | null;
  decimals: Decimals;
}) {
  if (average === null) {
    return (
      <p className={styles.note}>
        {plural(LATEST_SOLVES - count, {
          one: 'Your first average of 12 comes after # more solve.',
          other: 'Your first average of 12 comes after # more solves.',
        })}
      </p>
    );
  }
  if (average === DNF) {
    return (
      <p className={styles.note}>
        <Trans>No average of the last 12: more than one of them has no time.</Trans>
      </p>
    );
  }
  return (
    <p className={styles.note}>
      <Trans>
        Blue line: your average of <span className={styles.largeOnly}>the last </span>12,{' '}
        {formatAverage(average, decimals)}.
        <span className={styles.largeOnly}>
          {' '}
          The best and the slowest solve are left out of it.
        </span>
      </Trans>
    </p>
  );
}

/** The place of the solves on the first day. */
export function NoSolves() {
  return (
    <section aria-labelledby="last-solves">
      <h2 id="last-solves" className={styles.heading}>
        <Trans>No solves yet</Trans>
      </h2>
      <p className={styles.firstDay}>
        <Trans>
          Your last twelve solves appear here. A first time of several minutes is normal, and it is
          the one you will enjoy looking back at.
        </Trans>
      </p>
      <div aria-hidden="true" className={styles.places}>
        {Array.from({ length: LATEST_SOLVES }, (_, index) => (
          <span key={index} />
        ))}
      </div>
      <TextLink to="/timer">
        <Trans>Open the timer</Trans>
      </TextLink>
    </section>
  );
}
