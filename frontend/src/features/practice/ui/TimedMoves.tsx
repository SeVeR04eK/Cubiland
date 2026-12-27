import { t } from '@lingui/core/macro';
import { Trans } from '@lingui/react/macro';
import { type ReactNode, useState } from 'react';

import { type Algorithm, CasePicture } from '@/features/algorithms';
import {
  BigTime,
  ForKeyboard,
  ForTouch,
  formatTime,
  newId,
  useHoldTimer,
} from '@/features/solving';
import { useTimeDecimals, useTimerSettings } from '@/features/settings';
import { cx } from '@/shared/lib/cx';
import { Button, LinkButton } from '@/shared/ui';

import type { Drill } from '../lib/drills';
import type { TimedAttempt } from '../model/finishedDrill';
import { DrillFrame } from './DrillFrame';
import { Moves } from './Moves';
import styles from './TimedMoves.module.css';

const MAX_DURATION_MS = 86_400_000;

interface TimedMovesProps {
  drill: Drill;
  /** The case of each repetition. */
  cases: readonly Algorithm[];
  /** What to do with the cube, until there is a time. */
  reminder: string;
  /** What to compare a time with, below it. */
  comparison?: (attempt: TimedAttempt) => ReactNode;
  /** The button that goes on after a time. */
  next: string;
  onFinish: (attempts: TimedAttempt[], averageMs: number) => void;
}

/** The moves of one case after the other, each time against the clock. */
export function TimedMoves({
  drill,
  cases,
  reminder,
  comparison,
  next,
  onFinish,
}: TimedMovesProps) {
  const decimals = useTimeDecimals();
  const [attempts, setAttempts] = useState<TimedAttempt[]>([]);
  const isDone = attempts.length === cases.length;
  const algorithm = cases[isDone ? attempts.length - 1 : attempts.length]!;
  const last = attempts.at(-1);

  // It starts as the user is used to. There is nothing to inspect, and any key ends it.
  const settings = useTimerSettings();
  const { attempt, onToggleClick } = useHoldTimer({
    settings: { ...settings, inspection: 'OFF', stop_trigger: 'ANY_KEY', timed_steps: 'OFF' },
    disabled: isDone,
    onInspect: () => {},
    onFinish: ({ durationMs }) =>
      setAttempts((earlier) => [
        ...earlier,
        {
          id: newId(),
          caseId: algorithm.id,
          timeMs: Math.min(durationMs, MAX_DURATION_MS),
          performedAt: new Date().toISOString(),
          succeeded: true,
        },
      ]),
  });
  const isRunning = attempt.phase === 'running';

  function showResult() {
    const total = attempts.reduce((sum, { timeMs }) => sum + timeMs, 0);
    onFinish(attempts, Math.round(total / attempts.length));
  }

  return (
    <DrillFrame
      drill={drill}
      bare={isRunning}
      progress={{
        placeOf: (number, total) => t`Time ${number} of ${total}`,
        total: cases.length,
        done: attempts.map(({ succeeded }) => succeeded),
        isLastShown: isDone,
      }}
    >
      <div className={cx(styles.page, isRunning && styles.running)}>
        <div className={styles.algorithm}>
          <div className={styles.picture}>
            <CasePicture algorithm={algorithm} />
          </div>
          <div>
            <h1 className={styles.title}>{algorithm.name}</h1>
            <Moves algorithm={algorithm} large />
          </div>
        </div>

        <p role="status" className={styles.time}>
          {isRunning ? (
            <span className={styles.reminder}>
              <ForKeyboard>
                <Trans>Press any key after the last move.</Trans>
              </ForKeyboard>
              <ForTouch>
                <Trans>Tap anywhere after the last move.</Trans>
              </ForTouch>
            </span>
          ) : last ? (
            <>
              <BigTime text={formatTime(last.timeMs, decimals)} className={styles.last} />
              {comparison && <span className={styles.comparison}>{comparison(last)}</span>}
            </>
          ) : (
            <span className={styles.reminder}>{reminder}</span>
          )}
        </p>

        <div className={styles.actions}>
          {isDone ? (
            // Its own key makes it a new button, which then takes the focus.
            <Button key="result" autoFocus onClick={showResult}>
              <Trans>See the result</Trans>
            </Button>
          ) : (
            <Button kind={isRunning ? 'secondary' : 'primary'} onClick={onToggleClick}>
              {isRunning ? t`Done` : last ? next : t`Start`}
            </Button>
          )}
          {!isRunning && !isDone && (
            <p className={cx(styles.hint, attempt.phase === 'armed' && styles.armed)}>
              <ForKeyboard>
                {attempt.phase === 'armed'
                  ? t`Release to start`
                  : attempt.phase === 'holding'
                    ? t`Keep holding`
                    : t`or hold the spacebar`}
              </ForKeyboard>
            </p>
          )}
        </div>
        <p className={cx(styles.slip, (isRunning || !last) && styles.hidden)}>
          <Trans>
            Did a move go wrong?{' '}
            <LinkButton onClick={() => setAttempts(attempts.slice(0, -1))}>
              Leave this time out
            </LinkButton>
          </Trans>
        </p>
      </div>
    </DrillFrame>
  );
}
