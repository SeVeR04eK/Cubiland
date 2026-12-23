import {
  type CSSProperties,
  type ReactNode,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';

import { cubeStateFromMoves } from '@/shared/lib/cubeState';
import { cx } from '@/shared/lib/cx';
import { useFocusMode } from '@/shared/lib/focusMode';
import {
  Button,
  CubeNet,
  ErrorState,
  LoadingState,
  StatusMessage,
  WorkspacePage,
} from '@/shared/ui';

import type { TimedSolve } from '../api/types';
import { formatMeasured, formatResult, formatTime } from '../lib/formatTime';
import { newId } from '../lib/newId';
import { type TimerPhase, useHoldTimer } from '../model/useHoldTimer';
import { useScrambles } from '../model/useScrambles';
import styles from './Timer.module.css';

/** The longest solve the API accepts, a day; only a forgotten timer gets there. */
const MAX_DURATION_MS = 86_400_000;

/** Where new solves go is added by who records them. */
export type FinishedSolve = Omit<TimedSolve, 'session_id'>;

interface TimerScreenProps {
  /** The solve that just ended; its time stays until the next one starts. */
  lastSolve: TimedSolve | null;
  onSolve: (solve: FinishedSolve) => void;
  /** Shown under the last time, such as whether it was saved. */
  result: ReactNode;
  /** The solves of the session, below the timer. */
  session: ReactNode;
  /** Keeps the spacebar from starting the timer behind a dialog. */
  paused?: boolean;
}

/** The timer itself: scramble, clock and cube. What happens to a solve is up to the caller. */
export function TimerScreen({
  lastSolve,
  onSolve,
  result,
  session,
  paused = false,
}: TimerScreenProps) {
  const { scramble, started, failures, next } = useScrambles();
  const moves = scramble.status === 'ready' ? scramble.moves : null;
  const stageRef = useRef<HTMLElement>(null);
  const actionRef = useRef<HTMLDivElement>(null);
  const scrambleTitleId = useId();

  const { phase, startedAt, surfaceProps, onToggleClick } = useHoldTimer({
    surfaceRef: stageRef,
    stopRef: actionRef,
    disabled: paused || moves === null,
    onFinish: (duration) => {
      onSolve({
        id: newId(),
        duration_ms: Math.min(duration, MAX_DURATION_MS),
        penalty: 'NONE',
        scramble: moves,
        solved_at: new Date().toISOString(),
      });
      next();
    },
  });
  const running = phase === 'running';

  // Before the first paint of the change, so the navigation does not linger.
  useLayoutEffect(() => {
    useFocusMode.setState({ active: running });
    return () => useFocusMode.setState({ active: false });
  }, [running]);

  if (!started) {
    return (
      <main className={styles.state}>
        {scramble.status === 'error' ? (
          <ErrorState
            headingLevel={1}
            title="Timer"
            message="The timer is unavailable."
            // A scramble generator that could not start keeps failing until the
            // page is loaded again.
            onRetry={failures > 1 ? () => window.location.reload() : next}
          />
        ) : (
          <LoadingState headingLevel={1} title="Timer" description="Preparing the timer…" />
        )}
      </main>
    );
  }

  const resting = phase === 'ready';

  return (
    <WorkspacePage
      title="Timer"
      subtitle="3×3×3 solve timing"
      className={cx(running && styles.focus)}
    >
      <section
        ref={stageRef}
        aria-label="Solve timer"
        className={cx(styles.stage, running && styles.running)}
        {...surfaceProps}
      >
        <div data-no-hold className={styles.scramble}>
          <h2 id={scrambleTitleId} className={styles.scrambleTitle}>
            Scramble
          </h2>
          {scramble.status === 'error' ? (
            <div className={styles.scrambleError}>
              <StatusMessage tone="error">The next scramble could not be generated.</StatusMessage>
              <Button kind="secondary" onClick={next}>
                Retry
              </Button>
            </div>
          ) : (
            <p aria-labelledby={scrambleTitleId} className={styles.moves}>
              {moves ?? 'Preparing the next scramble…'}
            </p>
          )}
        </div>

        <div className={styles.clock}>
          <p className={styles.badge}>{running ? 'Running' : 'Ready'}</p>
          <Digits
            phase={phase}
            text={resting && lastSolve ? formatResult(lastSolve) : '00.00'}
            startedAt={startedAt}
          />
          <Hint phase={phase} />
          <div ref={actionRef} className={cx(styles.action, !running && styles.actionOnFocus)}>
            <Button aria-disabled={!running && moves === null} onClick={onToggleClick}>
              {running ? 'Stop solve' : 'Start solve'}
            </Button>
          </div>
          {!running && lastSolve && (
            // Keeps its place while the timer is held, so that nothing moves
            // under the finger.
            <div className={cx(styles.result, !resting && styles.hidden)}>{result}</div>
          )}
        </div>
        <p role="status" className="visually-hidden">
          {!running && lastSolve && `Stopped at ${formatMeasured(lastSolve)}`}
        </p>
      </section>

      {!running && (
        <div className={styles.panels}>
          {session}
          <section aria-label="Scramble preview" className={cx(styles.panel, styles.preview)}>
            <p className={cx(styles.label, styles.previewLabel)}>Scramble preview</p>
            {moves && <CubeNet state={cubeStateFromMoves(moves)} className={styles.net} />}
            <p className={styles.caption}>Hold green in front, white on top.</p>
          </section>
        </div>
      )}
    </WorkspacePage>
  );
}

const HOLD_HINTS: Partial<Record<TimerPhase, string>> = {
  holding: 'Keep holding…',
  armed: 'Release to start.',
};

/** What to do next, worded for a keyboard or, on touch screens, for a finger. */
function Hint({ phase }: { phase: TimerPhase }) {
  if (HOLD_HINTS[phase]) return <p className={styles.hint}>{HOLD_HINTS[phase]}</p>;
  if (phase === 'running') {
    return (
      <p className={styles.hint}>
        <span className={styles.keyboardOnly}>Press the spacebar to stop.</span>
        <span className={styles.touchOnly}>Tap Stop solve to finish.</span>
      </p>
    );
  }
  return (
    <p className={styles.hint}>
      <span className={styles.keyboardOnly}>Hold the spacebar, then release to start.</span>
      <span className={styles.touchOnly}>Touch and hold the timer, then release to start.</span>
      <span className={styles.touchOnly}>Keyboard: hold Space, then release.</span>
    </p>
  );
}

interface DigitsProps {
  phase: TimerPhase;
  /** Shown while the timer is not running. */
  text: string;
  startedAt: number;
}

/** The large time. While running it shows tenths, which can still be read. */
function Digits({ phase, text, startedAt }: DigitsProps) {
  return (
    <p
      role="timer"
      className={cx(
        styles.digits,
        phase === 'holding' && styles.holding,
        phase === 'armed' && styles.armed,
      )}
    >
      {phase === 'running' ? <RunningTime startedAt={startedAt} /> : <Time text={text} />}
    </p>
  );
}

function RunningTime({ startedAt }: { startedAt: number }) {
  const [text, setText] = useState('0.0');

  useEffect(() => {
    let frame = requestAnimationFrame(function update() {
      setText(formatTime(Math.max(0, performance.now() - startedAt), 1));
      frame = requestAnimationFrame(update);
    });
    return () => cancelAnimationFrame(frame);
  }, [startedAt]);

  return <Time text={text} />;
}

/** The number of characters lets the styles shrink a time of an hour or more. */
function Time({ text }: { text: string }) {
  return (
    <span className={styles.time} style={{ '--characters': text.length } as CSSProperties}>
      {text.split(/([.:])/).map((part, index) =>
        // Every second part is a separator.
        index % 2 === 0 ? (
          part
        ) : (
          <span key={index} className={styles.separator}>
            {part}
          </span>
        ),
      )}
    </span>
  );
}
