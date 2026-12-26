import type { ReactNode } from 'react';

import { TIME_DECIMALS, type TimerSettings } from '@/features/settings';
import { BigTime, formatTime } from '@/features/solving';
import { cx } from '@/shared/lib/cx';
import { Skeleton } from '@/shared/ui';

import styles from './SolvePreview.module.css';

/** A time as in the design, with all the digits that a setting can show. */
const EXAMPLE_MS = 58_412;
const PLANNING_SECONDS = { OFF: 0, '15S': 15, '17S': 17 };

interface SolvePreviewProps {
  /** Undefined while they are loading. */
  settings: TimerSettings | undefined;
  /** Where to try it. */
  children: ReactNode;
}

/** What the settings mean for a solve, step by step. */
export function SolvePreview({ settings, children }: SolvePreviewProps) {
  return (
    <div data-ground="mat" className={styles.mat}>
      <h1 className={styles.title}>Timer settings</h1>
      <p className={styles.lead}>This is how your next solve runs.</p>
      <p className={styles.short}>
        {settings ? inShort(settings) : <Skeleton width="min(100%, 300px)" />}
      </p>
      <ol className={styles.steps}>
        {settings ? <Steps settings={settings} /> : <StepsLoading />}
      </ol>
      <div className={styles.action}>{children}</div>
    </div>
  );
}

function Steps({ settings }: { settings: TimerSettings }) {
  const decimals = TIME_DECIMALS[settings.time_precision];
  const seconds = PLANNING_SECONDS[settings.inspection];
  return (
    <>
      <li>
        <BigTime text={String(seconds)} className={styles.time} />
        <p className={styles.text}>
          {seconds
            ? `Seconds to plan.${settings.inspection_alerts ? ' You are warned after 8 and 12.' : ''}`
            : 'No time to plan. The clock starts when you let go.'}
        </p>
      </li>
      <li className={styles.ready}>
        <BigTime text={formatTime(0, decimals)} className={cx(styles.time, styles.clock)} />
        <p className={styles.text}>
          {settings.hold_duration_ms
            ? `Hold for ${settings.hold_duration_ms / 1000} seconds, until the screen turns green.`
            : 'No need to hold. The screen turns green at once.'}
        </p>
      </li>
      <li>
        <BigTime
          text={formatTime(EXAMPLE_MS, decimals)}
          className={cx(styles.time, styles.clock)}
        />
        <p className={styles.text}>
          {settings.stop_trigger === 'ANY_KEY' ? 'Any key' : 'The spacebar'}
          {settings.timed_steps === 'OFF' ? ' ' : ' ends a step, and after the last one it '}
          stops the clock
          {settings.auto_save_solves ? ' and saves the time.' : ', you save the time.'}
        </p>
      </li>
    </>
  );
}

function StepsLoading() {
  return Array.from({ length: 3 }, (_, index) => (
    <li key={index} aria-hidden="true">
      <Skeleton className={cx(styles.timeShape, index > 0 && styles.clock)} />
      <p className={styles.text}>
        <Skeleton width="min(100%, 300px)" />
      </p>
    </li>
  ));
}

/** The same in one sentence, for a phone. A touch always stops the clock. */
function inShort({ inspection, hold_duration_ms, timed_steps }: TimerSettings): string {
  const seconds = PLANNING_SECONDS[inspection];
  const hold = hold_duration_ms / 1000;
  const end = `tap anywhere ${timed_steps === 'OFF' ? 'to stop' : 'after each step'}.`;
  if (!seconds) {
    return `${hold ? `Hold for ${hold} seconds` : 'Let go without waiting'}, ${end}`;
  }
  const start = hold ? `hold for ${hold} seconds` : 'let go without waiting';
  return `Plan for ${seconds} seconds, ${start}, ${end}`;
}
