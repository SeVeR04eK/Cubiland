import {
  type CSSProperties,
  type ReactNode,
  type RefObject,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';

import { cubeStateFromMoves } from '@/shared/lib/cubeState';
import { cx } from '@/shared/lib/cx';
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
  /** Leads to the solve history, for those who have one. */
  tabs?: ReactNode;
  /** Keeps the spacebar from starting the timer behind a dialog. */
  paused?: boolean;
}

/** The timer itself: scramble, clock and cube. What happens to a solve is up to the caller. */
export function TimerScreen({
  lastSolve,
  onSolve,
  result,
  session,
  tabs,
  paused = false,
}: TimerScreenProps) {
  const { scramble, started, failures, next } = useScrambles();
  const moves = scramble.status === 'ready' ? scramble.moves : null;
  const stageRef = useRef<HTMLElement>(null);
  const scrambleRef = useRef<HTMLDivElement>(null);
  const scrambleTitleId = useId();

  const { phase, startedAt, surfaceProps, onToggleClick } = useHoldTimer({
    surfaceRef: stageRef,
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
  useCentredClock(stageRef, scrambleRef, started);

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

  return (
    <WorkspacePage title="Timer" subtitle="3×3×3 solve timing">
      {tabs}
      <section ref={stageRef} aria-label="Solve timer" className={styles.stage} {...surfaceProps}>
        <div ref={scrambleRef} data-no-hold className={styles.scramble}>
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
          <Digits
            phase={phase}
            text={phase === 'ready' && lastSolve ? formatResult(lastSolve) : '00.00'}
            startedAt={startedAt}
          />
          <p className={styles.hint}>
            <span className={styles.keyboardOnly}>Hold the spacebar, then release to start.</span>
            <span className={styles.touchOnly}>
              Touch and hold the timer, then release to start.
            </span>
            <span className={styles.touchOnly}>Keyboard: hold Space, then release.</span>
          </p>
          <div className={styles.action}>
            <Button aria-disabled={!running && moves === null} onClick={onToggleClick}>
              {running ? 'Stop solve' : 'Start solve'}
            </Button>
          </div>
          <div className={styles.result}>{lastSolve && result}</div>
        </div>
        <p role="status" className="visually-hidden">
          {!running && lastSolve && `Stopped at ${formatMeasured(lastSolve)}`}
        </p>
      </section>

      <div className={styles.panels}>
        {session}
        <section aria-label="Scramble preview" className={cx(styles.panel, styles.preview)}>
          <p className={cx(styles.label, styles.previewLabel)}>Scramble preview</p>
          {moves && <CubeNet state={cubeStateFromMoves(moves)} className={styles.net} />}
          <p className={styles.caption}>Hold green in front, white on top.</p>
        </section>
      </div>
    </WorkspacePage>
  );
}

/**
 * Tells the styles where the middle of the screen is, seen from the stage. The
 * clock rests there where the page has room for it, so that it stays where it
 * is when everything else disappears for a solve.
 */
function useCentredClock(
  stageRef: RefObject<HTMLElement | null>,
  scrambleRef: RefObject<HTMLElement | null>,
  shown: boolean,
) {
  useLayoutEffect(() => {
    const stage = stageRef.current;
    const scramble = scrambleRef.current;
    if (!stage || !scramble) return;

    function measure(stage: HTMLElement, scramble: HTMLElement) {
      const { left, width } = stage.getBoundingClientRect();
      const offCentre = document.documentElement.clientWidth / 2 - (left + width / 2);
      const scrambleBottom = scramble.getBoundingClientRect().bottom + window.scrollY;
      stage.style.setProperty('--off-centre', `${offCentre}px`);
      stage.style.setProperty('--scramble-bottom', `${scrambleBottom}px`);
    }

    const update = () => measure(stage, scramble);
    update();
    window.addEventListener('resize', update);
    // A longer scramble can take another line.
    const observer = 'ResizeObserver' in window ? new ResizeObserver(update) : undefined;
    observer?.observe(scramble);
    return () => {
      window.removeEventListener('resize', update);
      observer?.disconnect();
    };
  }, [stageRef, scrambleRef, shown]);
}

interface DigitsProps {
  phase: TimerPhase;
  /** Shown while the timer is not running. */
  text: string;
  startedAt: number;
}

/**
 * The large time. From the moment it is held until the solve ends it is all
 * there is to see, in the middle of the screen. While running it shows tenths,
 * which can still be read.
 */
function Digits({ phase, text, startedAt }: DigitsProps) {
  const placeRef = useRef<HTMLParagraphElement>(null);
  const faceRef = useRef<HTMLSpanElement>(null);
  const alone = phase !== 'ready';
  const wasAlone = useRef(alone);

  // Where the page has no room for it in the middle, the clock glides there
  // and back instead of jumping.
  useLayoutEffect(() => {
    if (wasAlone.current === alone) return;
    wasAlone.current = alone;
    if (!placeRef.current || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      return;
    }
    const { left, top, width, height } = placeRef.current.getBoundingClientRect();
    const { clientWidth, clientHeight } = document.documentElement;
    const x = left + width / 2 - clientWidth / 2;
    const y = top + height / 2 - clientHeight / 2;
    if (Math.abs(x) < 1 && Math.abs(y) < 1) return;
    const from = alone ? `translate(${x}px, ${y}px)` : `translate(${-x}px, ${-y}px)`;
    faceRef.current?.animate?.([{ transform: from }, { transform: 'none' }], {
      duration: 200,
      easing: 'cubic-bezier(0.16, 1, 0.3, 1)',
    });
  }, [alone]);

  return (
    <p
      ref={placeRef}
      role="timer"
      className={cx(
        styles.digits,
        alone && styles.alone,
        phase === 'holding' && styles.holding,
        phase === 'armed' && styles.armed,
      )}
    >
      <span ref={faceRef} className={styles.face}>
        {phase === 'running' ? <RunningTime startedAt={startedAt} /> : <Time text={text} />}
      </span>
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
