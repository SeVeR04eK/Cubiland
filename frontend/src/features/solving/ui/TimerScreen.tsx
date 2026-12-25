import type { ReactNode } from 'react';

import { type TimerSettings, useTimeDecimals, useTimerSettings } from '@/features/settings';
import { cubeStateFromMoves, SOLVED_CUBE } from '@/shared/lib/cubeState';
import { cx } from '@/shared/lib/cx';
import { Button, CubeNet } from '@/shared/ui';

import type { TimedSolve } from '../api/types';
import { formatMeasured, formatResult, formatTime } from '../lib/formatTime';
import { formatInspection, INSPECTION_SECONDS } from '../lib/inspection';
import { newId } from '../lib/newId';
import { prepareSound } from '../lib/sound';
import { useGivenScramble } from '../model/useGivenScramble';
import { useHoldTimer } from '../model/useHoldTimer';
import { useInspectionAlerts } from '../model/useInspectionAlerts';
import { useScrambles } from '../model/useScrambles';
import { Clock } from './Clock';
import { StartHint } from './Hints';
import { InspectionNotes, SecondStickers } from './Inspection';
import { Scramble } from './Scramble';
import styles from './Timer.module.css';

/** The longest solve the API accepts, a day; only a forgotten timer gets there. */
const MAX_DURATION_MS = 86_400_000;

/** Where new solves go is added by who records them. */
export type FinishedSolve = Omit<TimedSolve, 'session_id'>;

interface TimerScreenProps {
  /** The solve that just ended; its time stays until the next one starts. */
  lastSolve: TimedSolve | null;
  /** Shows the last time as a personal best. */
  isRecord?: boolean;
  /** The settings are those the solve began with. */
  onSolve: (solve: FinishedSolve, settings: TimerSettings) => void;
  /** What there is to say and to do about the last solve. */
  result: ReactNode;
  /** The solves of the session, on a sheet beside the timer. */
  sheet: ReactNode;
  /** Keeps the spacebar from starting the timer behind a dialog. */
  paused?: boolean;
  /** Whether the user is choosing a session, which on a phone covers the clock. */
  isChoosing?: boolean;
  /** Leads to the timer settings, which need an account. */
  hasSettings?: boolean;
}

/** The timer itself: scramble, clock and the scrambled cube. What happens to a solve is up to the caller. */
export function TimerScreen({
  lastSolve,
  isRecord,
  onSolve,
  result,
  sheet,
  paused = false,
  isChoosing = false,
  hasSettings = false,
}: TimerScreenProps) {
  const { scramble, needsReload, next } = useScrambles(useGivenScramble());
  const moves = scramble.status === 'ready' ? scramble.moves : null;

  const settings = useTimerSettings();
  const decimals = useTimeDecimals();
  const { attempt, cancelInspection, surfaceProps, onToggleClick } = useHoldTimer({
    settings,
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
  const call = useInspectionAlerts(attempt.settings.inspection_alerts ? inspectedFrom : null);

  // More than two digits cannot be read while they run.
  const shown = attempt.settings.time_precision === 'SECONDS' ? 0 : 2;
  let live;
  if (running) {
    live = { from: startedAt, format: (ms: number) => formatTime(ms, shown) };
  } else if (inspecting) {
    live = {
      from: inspectedFrom,
      format: (ms: number) => formatInspection(attempt.settings, ms),
    };
  }
  const isHeld = phase === 'holding' || phase === 'armed';

  return (
    <main className={styles.page}>
      <h1 className="visually-hidden">Timer</h1>
      <section aria-label="Solve timer" data-ground="mat" className={styles.mat} {...surfaceProps}>
        <Scramble
          scramble={scramble}
          needsReload={needsReload}
          dimmed={isChoosing}
          hasSettings={hasSettings}
          onNext={next}
        />
        <div className={styles.stage}>
          <Clock
            phase={phase}
            atRest={lastSolve ? formatResult(lastSolve, decimals) : formatTime(0, decimals)}
            measured={lastSolve ? formatTime(lastSolve.duration_ms, decimals) : undefined}
            zero={formatTime(0, shown)}
            isRecord={isRecord}
            live={live}
            above={
              inspecting &&
              attempt.settings.inspection_countdown && (
                <SecondStickers
                  key={inspectedFrom}
                  from={inspectedFrom}
                  seconds={INSPECTION_SECONDS[attempt.settings.inspection]}
                  hidden={isHeld}
                />
              )
            }
            below={
              inspecting && (
                <InspectionNotes call={call} hidden={isHeld} onCancel={cancelInspection} />
              )
            }
          />
          {/* For those who cannot hold a key or the screen; it is seen once it has the focus. */}
          <Button
            kind="secondary"
            size="small"
            aria-disabled={!running && moves === null}
            className={styles.start}
            onClick={onToggleClick}
          >
            {running ? 'Stop solve' : inspects && !inspecting ? 'Start inspection' : 'Start solve'}
          </Button>
          {lastSolve ? (
            <div className={cx(styles.result, isRecord && styles.record)}>{result}</div>
          ) : (
            <p className={styles.hint}>
              <StartHint inspects={inspects} />
            </p>
          )}
        </div>
        <div className={cx(styles.check, moves === null && styles.unknown)}>
          {!lastSolve && <p>Check your scramble: green in front, white on top.</p>}
          <CubeNet state={moves ? cubeStateFromMoves(moves) : SOLVED_CUBE} className={styles.net} />
        </div>
        <p role="status" className="visually-hidden">
          {!running && lastSolve && `Stopped at ${formatMeasured(lastSolve, decimals)}`}
        </p>
      </section>
      <aside aria-label="This session" data-ground="sheet" className={styles.sheet}>
        <div className={styles.sheetContent}>{sheet}</div>
      </aside>
    </main>
  );
}
