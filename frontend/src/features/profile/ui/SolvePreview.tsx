import { t } from '@lingui/core/macro';
import { Trans } from '@lingui/react/macro';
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
      <h1 className={styles.title}>
        <Trans>Settings</Trans>
      </h1>
      <p className={styles.lead}>
        <Trans>This is how your next solve runs.</Trans>
      </p>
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
          {seconds ? t`Seconds to plan.` : t`No time to plan. The clock starts when you let go.`}
          {seconds > 0 && settings.inspection_alerts && (
            <>
              {' '}
              <Trans>You are warned after 8 and 12.</Trans>
            </>
          )}
        </p>
      </li>
      <li className={styles.ready}>
        <BigTime text={formatTime(0, decimals)} className={cx(styles.time, styles.clock)} />
        <p className={styles.text}>
          {settings.hold_duration_ms
            ? t`Hold for ${settings.hold_duration_ms / 1000} seconds, until the screen turns green.`
            : t`No need to hold. The screen turns green at once.`}
        </p>
      </li>
      <li>
        <BigTime
          text={formatTime(EXAMPLE_MS, decimals)}
          className={cx(styles.time, styles.clock)}
        />
        <p className={styles.text}>{howItStops(settings)}</p>
      </li>
    </>
  );
}

function howItStops({ stop_trigger, timed_steps, auto_save_solves }: TimerSettings): string {
  const isAnyKey = stop_trigger === 'ANY_KEY';
  if (timed_steps === 'OFF') {
    if (auto_save_solves) {
      return isAnyKey
        ? t`Any key stops the clock and saves the time.`
        : t`The spacebar stops the clock and saves the time.`;
    }
    return isAnyKey
      ? t`Any key stops the clock, you save the time.`
      : t`The spacebar stops the clock, you save the time.`;
  }
  if (auto_save_solves) {
    return isAnyKey
      ? t`Any key ends a step, and after the last one it stops the clock and saves the time.`
      : t`The spacebar ends a step, and after the last one it stops the clock and saves the time.`;
  }
  return isAnyKey
    ? t`Any key ends a step, and after the last one it stops the clock, you save the time.`
    : t`The spacebar ends a step, and after the last one it stops the clock, you save the time.`;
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
  const end = timed_steps === 'OFF' ? t`tap anywhere to stop.` : t`tap anywhere after each step.`;
  if (!seconds) {
    return hold ? t`Hold for ${hold} seconds, ${end}` : t`Let go without waiting, ${end}`;
  }
  return hold
    ? t`Plan for ${seconds} seconds, hold for ${hold} seconds, ${end}`
    : t`Plan for ${seconds} seconds, let go without waiting, ${end}`;
}
