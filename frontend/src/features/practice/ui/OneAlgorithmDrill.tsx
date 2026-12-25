import { useState } from 'react';

import { CasePicture } from '@/features/algorithms';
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
import { type TimedAttempt, useFinishDrill } from '../model/finishedDrill';
import { usePractisedCase } from '../model/usePractisedCase';
import { DrillFrame } from './DrillFrame';
import { Moves } from './Moves';
import styles from './OneAlgorithmDrill.module.css';

/** As many as BR-PRC-002 says. */
const REPETITIONS = 10;
const MAX_DURATION_MS = 86_400_000;

/** The same moves ten times, each time against the clock. */
export function OneAlgorithmDrill({ drill }: { drill: Drill }) {
  const algorithm = usePractisedCase();
  const decimals = useTimeDecimals();
  const [attempts, setAttempts] = useState<TimedAttempt[]>([]);
  const finish = useFinishDrill(drill);
  const isDone = attempts.length === REPETITIONS;
  const last = attempts.at(-1);

  // It starts as the user is used to. There is nothing to inspect, and any key ends it.
  const settings = useTimerSettings();
  const { attempt, onToggleClick } = useHoldTimer({
    settings: { ...settings, inspection: 'OFF', stop_trigger: 'ANY_KEY' },
    disabled: isDone,
    onInspect: () => {},
    onFinish: ({ durationMs }) =>
      setAttempts((earlier) => [
        ...earlier,
        {
          id: newId(),
          timeMs: Math.min(durationMs, MAX_DURATION_MS),
          performedAt: new Date().toISOString(),
          succeeded: true,
        },
      ]),
  });
  const isRunning = attempt.phase === 'running';

  function showResult() {
    const total = attempts.reduce((sum, { timeMs }) => sum + timeMs, 0);
    finish(attempts, Math.round(total / attempts.length), algorithm.id);
  }

  return (
    <DrillFrame
      drill={drill}
      bare={isRunning}
      progress={{
        unit: 'Time',
        total: REPETITIONS,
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
              <ForKeyboard>Press any key after the last move.</ForKeyboard>
              <ForTouch>Tap anywhere after the last move.</ForTouch>
            </span>
          ) : last ? (
            <BigTime text={formatTime(last.timeMs, decimals)} className={styles.last} />
          ) : (
            <span className={styles.reminder}>
              Start with a solved cube and go on from there. You never have to set it up again.
            </span>
          )}
        </p>

        <div className={styles.actions}>
          {isDone ? (
            // Its own key makes it a new button, which then takes the focus.
            <Button key="result" autoFocus onClick={showResult}>
              See the result
            </Button>
          ) : (
            <Button kind={isRunning ? 'secondary' : 'primary'} onClick={onToggleClick}>
              {isRunning ? 'Done' : last ? 'Once more' : 'Start'}
            </Button>
          )}
          {!isRunning && !isDone && (
            <p className={cx(styles.hint, attempt.phase === 'armed' && styles.armed)}>
              <ForKeyboard>
                {attempt.phase === 'armed'
                  ? 'Release to start'
                  : attempt.phase === 'holding'
                    ? 'Keep holding'
                    : 'or hold the spacebar'}
              </ForKeyboard>
            </p>
          )}
        </div>
        <p className={cx(styles.slip, (isRunning || !last) && styles.hidden)}>
          Did a move go wrong?{' '}
          <LinkButton onClick={() => setAttempts(attempts.slice(0, -1))}>
            Leave this time out
          </LinkButton>
        </p>
      </div>
    </DrillFrame>
  );
}
