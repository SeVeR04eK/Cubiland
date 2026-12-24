import {
  type CSSProperties,
  type ReactNode,
  useEffect,
  useEffectEvent,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';

import { type TimerSettings, useTimeDecimals, useTimerSettings } from '@/features/settings';
import { cubeStateFromMoves } from '@/shared/lib/cubeState';
import { cx } from '@/shared/lib/cx';
import { prefersReducedMotion } from '@/shared/lib/prefersReducedMotion';
import {
  Button,
  CubeNet,
  ErrorState,
  LoadingState,
  StatusMessage,
  WorkspacePage,
} from '@/shared/ui';

import type { TimedSolve } from '../api/types';
import { type Decimals, formatMeasured, formatResult, formatTime } from '../lib/formatTime';
import { formatInspection } from '../lib/inspection';
import { newId } from '../lib/newId';
import { prepareSound } from '../lib/sound';
import { type TimerPhase, useHoldTimer } from '../model/useHoldTimer';
import { useInspectionAlerts } from '../model/useInspectionAlerts';
import { useGivenScramble } from '../model/useGivenScramble';
import { useScrambles } from '../model/useScrambles';
import styles from './Timer.module.css';

/** The longest solve the API accepts, a day; only a forgotten timer gets there. */
const MAX_DURATION_MS = 86_400_000;

/** Where new solves go is added by who records them. */
export type FinishedSolve = Omit<TimedSolve, 'session_id'>;

interface TimerScreenProps {
  /** The solve that just ended; its time stays until the next one starts. */
  lastSolve: TimedSolve | null;
  /** The settings are those the solve began with. */
  onSolve: (solve: FinishedSolve, settings: TimerSettings) => void;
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
  const { scramble, started, needsReload, next } = useScrambles(useGivenScramble());
  const moves = scramble.status === 'ready' ? scramble.moves : null;
  const stageRef = useRef<HTMLElement>(null);
  const scrambleTitleId = useId();

  const settings = useTimerSettings();
  const decimals = useTimeDecimals();
  const { attempt, cancelInspection, surfaceProps, onToggleClick } = useHoldTimer({
    settings,
    surfaceRef: stageRef,
    disabled: paused || moves === null,
    onInspect: ({ inspection_alerts }) => {
      if (inspection_alerts) prepareSound();
    },
    onFinish: ({ durationMs, penalty, settings }) => {
      onSolve(
        {
          id: newId(),
          duration_ms: Math.min(durationMs, MAX_DURATION_MS),
          penalty,
          scramble: moves,
          solved_at: new Date().toISOString(),
        },
        settings,
      );
      next();
    },
  });
  const { phase, inspectedFrom, startedAt } = attempt;
  const running = phase === 'running';
  const inspecting = inspectedFrom !== null;
  const inspects = settings.inspection !== 'OFF';
  const alert = useInspectionAlerts(attempt.settings.inspection_alerts ? inspectedFrom : null);

  let clock;
  if (running) {
    // Tenths can still be read while they run.
    const shown = attempt.settings.time_precision === 'SECONDS' ? 0 : 1;
    clock = <LiveTime key={startedAt} from={startedAt} format={(ms) => formatTime(ms, shown)} />;
  } else if (inspecting) {
    clock = (
      <LiveTime
        key={inspectedFrom}
        from={inspectedFrom}
        format={(ms) => formatInspection(attempt.settings, ms)}
      />
    );
  } else {
    const atRest = phase === 'ready' || phase === 'pressed';
    clock = (
      <Time text={atRest && lastSolve ? formatResult(lastSolve, decimals) : zero(decimals)} />
    );
  }

  if (!started) {
    return (
      <main className={styles.state}>
        {scramble.status === 'error' ? (
          <ErrorState
            headingLevel={1}
            title="Timer"
            message="The timer is unavailable."
            onRetry={needsReload ? () => window.location.reload() : next}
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
        <div data-no-hold className={styles.scramble}>
          <h2 id={scrambleTitleId} className={styles.scrambleTitle}>
            Scramble
          </h2>
          {scramble.status === 'error' ? (
            <div className={styles.scrambleError}>
              <StatusMessage tone="error">The next scramble could not be generated.</StatusMessage>
              {needsReload ? (
                <Button kind="secondary" onClick={() => window.location.reload()}>
                  Reload the page
                </Button>
              ) : (
                <Button kind="secondary" onClick={next}>
                  Retry
                </Button>
              )}
            </div>
          ) : (
            <p aria-labelledby={scrambleTitleId} className={styles.moves}>
              {moves ?? 'Preparing the next scramble…'}
            </p>
          )}
        </div>

        <div className={styles.clock}>
          <Digits phase={phase} holdMs={attempt.settings.hold_duration_ms}>
            {clock}
          </Digits>
          <p className={styles.hint}>
            {inspects ? (
              <>
                <span className={styles.keyboardOnly}>
                  Press the spacebar to start the inspection.
                </span>
                <span className={styles.touchOnly}>Tap the timer to start the inspection.</span>
                <span className={styles.touchOnly}>Keyboard: press Space.</span>
              </>
            ) : (
              <StartHint />
            )}
          </p>
          <div className={cx(styles.action, inspecting && styles.actionInspecting)}>
            <Button aria-disabled={!running && moves === null} onClick={onToggleClick}>
              {running
                ? 'Stop solve'
                : inspects && !inspecting
                  ? 'Start inspection'
                  : 'Start solve'}
            </Button>
          </div>
          <div className={styles.result}>{lastSolve && result}</div>
          {inspecting && (
            <div className={styles.inspection}>
              <p role="status" className={styles.alert}>
                {alert}
              </p>
              <p className={styles.hint}>
                <StartHint />
              </p>
              <Button kind="secondary" onClick={cancelInspection}>
                Cancel inspection
              </Button>
            </div>
          )}
        </div>
        <p role="status" className="visually-hidden">
          {!running && lastSolve && `Stopped at ${formatMeasured(lastSolve, decimals)}`}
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

function StartHint() {
  return (
    <>
      <span className={styles.keyboardOnly}>Hold the spacebar, then release to start.</span>
      <span className={styles.touchOnly}>Touch and hold the timer, then release to start.</span>
      <span className={styles.touchOnly}>Keyboard: hold Space, then release.</span>
    </>
  );
}

/** The clock before the first solve, such as "00.00". */
function zero(decimals: Decimals): string {
  return `0${formatTime(0, decimals)}`;
}

/** How long the clock takes to the middle of the screen and back, unless it is held. */
const GLIDE_MS = 300;

interface DigitsProps {
  phase: TimerPhase;
  holdMs: number;
  children: ReactNode;
}

/**
 * The large time. From the moment it is held or the inspection begins until the
 * solve ends it is in the middle of the screen, with nothing else around it but
 * what the inspection needs.
 */
function Digits({ phase, holdMs, children }: DigitsProps) {
  const placeRef = useRef<HTMLParagraphElement>(null);
  const faceRef = useRef<HTMLSpanElement>(null);
  const alone = phase !== 'ready' && phase !== 'pressed';
  const glideMs = phase === 'holding' || phase === 'armed' ? holdMs : GLIDE_MS;
  const wasAlone = useRef(alone);

  // The clock glides from its card to the middle of the screen and back. It
  // arrives when it has been held for long enough to start.
  useLayoutEffect(() => {
    if (wasAlone.current === alone) return;
    wasAlone.current = alone;
    if (!placeRef.current || prefersReducedMotion()) {
      return;
    }
    const { left, top, width, height } = placeRef.current.getBoundingClientRect();
    const { clientWidth, clientHeight } = document.documentElement;
    const x = left + width / 2 - clientWidth / 2;
    const y = top + height / 2 - clientHeight / 2;
    if (Math.abs(x) < 1 && Math.abs(y) < 1) return;
    const face = faceRef.current;
    if (!face?.animate) return;
    // Released on the way there, it turns round where it is.
    const { m41, m42 } = new DOMMatrix(getComputedStyle(face).transform);
    const side = alone ? 1 : -1;
    const from = `translate(${side * x + m41}px, ${side * y + m42}px)`;
    face.animate([{ transform: from }, { transform: 'none' }], {
      duration: glideMs,
      easing: 'cubic-bezier(0.4, 0, 0.2, 1)',
    });
  }, [alone, glideMs]);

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
        {children}
      </span>
    </p>
  );
}

interface LiveTimeProps {
  /** On the clock of performance.now(). Another start needs another key. */
  from: number;
  format: (ms: number) => string;
}

/** The time since then, kept up to date. */
function LiveTime({ from, format }: LiveTimeProps) {
  const [text, setText] = useState(() => format(0));
  const update = useEffectEvent(() => setText(format(Math.max(0, performance.now() - from))));

  useEffect(() => {
    let frame = requestAnimationFrame(function tick() {
      update();
      frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, []);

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
