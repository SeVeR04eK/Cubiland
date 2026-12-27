import { plural, t } from '@lingui/core/macro';
import { useQuery } from '@tanstack/react-query';
import type { CSSProperties } from 'react';

import { useAuthStore } from '@/features/identity';
import { useTimeDecimals } from '@/features/settings';
import { formatMeasured } from '@/features/solving';
import { formatTick, timeTicks } from '@/features/statistics';
import { cx } from '@/shared/lib/cx';
import { formatRecentDateTime } from '@/shared/lib/formatDate';
import { useFailureMessage } from '@/shared/ui';

import { attemptsQuery, LAST_ATTEMPTS } from '../api/queries';
import type { Attempt } from '../api/types';
import styles from './Attempts.module.css';

/** The last attempts of a user who is signed in. Nothing before the first one. */
export function Attempts({ caseId }: { caseId: string }) {
  const signedIn = useAuthStore((state) => state.status === 'authenticated');
  const { data, isError, refetch } = useQuery({ ...attemptsQuery(caseId), enabled: signedIn });
  const decimals = useTimeDecimals();
  useFailureMessage(
    {
      title: t`Your attempts did not load`,
      description: t`Everything else about this case is here.`,
    },
    signedIn && isError,
    () => void refetch(),
  );
  if (!signedIn || !data || data.items.length === 0) return null;

  const attempts = data.items.toReversed();
  const times = attempts.map(({ duration_ms }) => duration_ms);
  const inWords = (duration_ms: number) => formatMeasured({ duration_ms }, decimals);
  const best = Math.min(...times);
  const average = Math.round(times.reduce((sum, time) => sum + time, 0) / times.length);

  return (
    <section>
      <div className={styles.head}>
        <h2 className={styles.title}>{titleOf(attempts.length, data.attempt_count)}</h2>
        <p className={styles.summary}>
          {times.length > 1 ? t`Best ${inWords(best)}, average ${inWords(average)}` : inWords(best)}
        </p>
      </div>
      {/* A single one has nothing to be compared with. */}
      {times.length > 1 && <AttemptsChart attempts={attempts} best={best} inWords={inWords} />}
    </section>
  );
}

function titleOf(shown: number, all: number): string {
  return all > shown
    ? plural(shown, { one: 'Your last attempt', other: 'Your last # attempts' })
    : plural(shown, { one: 'Your first attempt', other: 'Your first # attempts' });
}

/** Where the highest and the lowest line are, in pixels from the top. */
const TOP = 37;
const BOTTOM = 156;
/** More lines would be too close to each other for their labels. */
const MOST_STEPS = 3;

/**
 * The times without those that are far slower than most, such as when the clock
 * ran on. They would press all the others together.
 */
function comparable(times: readonly number[]): number[] {
  const middle = times.toSorted((a, b) => a - b)[Math.floor((times.length - 1) / 2)]!;
  return times.filter((time) => time <= 3 * middle);
}

interface AttemptsChartProps {
  /** Oldest first. */
  attempts: Attempt[];
  best: number;
  inWords: (ms: number) => string;
}

/** Every attempt as a sticker. There is a place for each of the last ones, so they fill up. */
function AttemptsChart({ attempts, best, inWords }: AttemptsChartProps) {
  const times = attempts.map(({ duration_ms }) => duration_ms);
  const ticks = timeTicks(comparable(times), MOST_STEPS);
  const [low, high] = [ticks[0]!, ticks.at(-1)!];
  // One that was left out stands over the highest line.
  const top = (ms: number) =>
    ms > high ? TOP - 20 : BOTTOM - ((ms - low) / (high - low)) * (BOTTOM - TOP);
  // Of equally fast ones, the first was the best.
  const bestPlace = times.indexOf(best);

  return (
    <div
      role="img"
      aria-label={t`Your times from the oldest to the newest: ${times.map(inWords).join(', ')}`}
      className={styles.chart}
    >
      {ticks.map((tick) => (
        <div key={tick} className={styles.line} style={{ top: top(tick) }}>
          {formatTick(tick, ticks[1]! - low)}
          {high < 60_000 && ' s'}
        </div>
      ))}
      {attempts.map(({ id, duration_ms, performed_at }, index) => (
        <div
          key={id}
          title={`${inWords(duration_ms)} · ${formatRecentDateTime(performed_at)}`}
          className={cx(styles.attempt, index === bestPlace && styles.best)}
          style={{ top: top(duration_ms), '--place': index / (LAST_ATTEMPTS - 1) } as CSSProperties}
        />
      ))}
    </div>
  );
}
