import { t } from '@lingui/core/macro';
import { Trans } from '@lingui/react/macro';
import { type ReactNode, useEffect } from 'react';

import { type TimerSettings, useTimeDecimals, useTimerSettings } from '@/features/settings';
import { cx } from '@/shared/lib/cx';
import { type Puzzle, scrambledCube, solvedPuzzle, USUAL_PUZZLE } from '@/shared/lib/puzzles';
import { Button, CubeNet } from '@/shared/ui';

import type { TimedSolve } from '../api/types';
import { formatMeasured, formatResult, formatTime, MAX_DURATION_MS } from '../lib/formatTime';
import { formatInspection, INSPECTION_SECONDS } from '../lib/inspection';
import { newId } from '../lib/newId';
import { endUndo } from '../lib/offerUndo';
import { prepareSound } from '../lib/sound';
import { lengthsOf, STEP_COUNTS, stepTimes } from '../lib/steps';
import { useTimeEntry } from '../model/timeEntry';
import { useStartingDevice } from '../model/connectedDevice';
import { useCubeProgress, useDevice } from '../model/useDevice';
import { useHoldTimer } from '../model/useHoldTimer';
import { useInspectionAlerts } from '../model/useInspectionAlerts';
import type { Scrambles } from '../model/useScrambles';
import { Clock } from './Clock';
import { DeviceTool } from './DeviceTool';
import { StartHint } from './Hints';
import { InspectionNotes, SecondStickers } from './Inspection';
import { Scramble } from './Scramble';
import { StepRow } from './StepRow';
import styles from './Timer.module.css';
import { TypedTime } from './TypedTime';

/** Where new solves go is added by who records them. */
export type FinishedSolve = Omit<TimedSolve, 'session_id'>;

interface TimerScreenProps {
  title?: string;
  /** The cube that the scrambles are for. */
  puzzle?: Puzzle;
  scrambles: Scrambles;
  /** The solve that just ended; its time stays until the next one starts. */
  lastSolve: TimedSolve | null;
  /** Shows the last time as a personal best. */
  isRecord?: boolean;
  /** The settings are those the solve began with. */
  onSolve: (solve: FinishedSolve, settings: TimerSettings) => void;
  /** Stands in place of how to start, before there is a last solve. */
  hint?: ReactNode;
  /** What there is to say and to do about the last solve. */
  result: ReactNode;
  /** The solves of the session, on a sheet beside the timer. */
  sheet: ReactNode;
  sheetLabel?: string;
  /** Keeps the spacebar from starting the timer behind a dialog. */
  paused?: boolean;
  /** Whether the user is choosing a session, which on a phone covers the clock. */
  isChoosing?: boolean;
  /** Leads to the timer settings, which need an account. */
  hasSettings?: boolean;
}

/** The timer itself: scramble, clock and the scrambled cube. What happens to a solve is up to the caller. */
export function TimerScreen({
  title = t`Timer`,
  puzzle = USUAL_PUZZLE,
  scrambles: { scramble, needsReload, canSkip, next },
  lastSolve,
  isRecord,
  onSolve,
  hint,
  result,
  sheet,
  sheetLabel = t`This session`,
  paused = false,
  isChoosing = false,
  hasSettings = false,
}: TimerScreenProps) {
  const moves = scramble.status === 'ready' ? scramble.moves : null;

  const settings = useTimerSettings();
  const decimals = useTimeDecimals();
  const isTyping = useTimeEntry((state) => state.isTyped);
  const device = useStartingDevice(puzzle);
  const cube = useCubeProgress(puzzle, moves);
  const isUnscrambled = device === 'cube' && !cube.progress?.isScrambled;
  const {
    attempt,
    device: clock,
    cancelInspection,
    surfaceProps,
    onToggleClick,
  } = useHoldTimer({
    settings,
    disabled: paused || moves === null || isTyping,
    hasDevice: device !== null,
    isUnscrambled,
    onInspect: ({ inspection_alerts }) => {
      if (inspection_alerts) prepareSound();
    },
    onFinish: ({ durationMs, stepEnds, penalty, settings, solution }) => {
      const atMost = (ms: number) => Math.min(ms, MAX_DURATION_MS);
      onSolve(
        {
          id: newId(),
          duration_ms: atMost(durationMs),
          step_ends_ms: stepEnds.length > 0 ? stepEnds.map(atMost) : null,
          penalty,
          scramble: moves,
          ...(solution && { reconstruction: solution }),
          solved_at: new Date().toISOString(),
        },
        settings,
      );
      next();
    },
  });
  useDevice({ puzzle, scramble: moves, cube, clock });
  /** It is saved even with auto-save off: whoever types a time wants to keep it. */
  function saveTyped(durationMs: number) {
    endUndo();
    onSolve(
      {
        id: newId(),
        duration_ms: durationMs,
        penalty: 'NONE',
        scramble: moves,
        solved_at: new Date().toISOString(),
      },
      { ...settings, auto_save_solves: true },
    );
    // One that is still being prepared was not used for this solve.
    if (scramble.status !== 'loading') next();
  }

  const { phase, inspectedFrom, startedAt, stepEnds } = attempt;
  const running = phase === 'running';
  useEffect(() => {
    if (running) endUndo();
  }, [running]);
  const inspecting = inspectedFrom !== null;
  const inspects = settings.inspection !== 'OFF';
  const lastTime = lastSolve ? formatMeasured(lastSolve, decimals) : '';
  /** The button could only begin an inspection, and that is not possible now. */
  const waitsForDevice = device !== null && (inspecting || !inspects || isUnscrambled);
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
  const stepCount = device ? 1 : STEP_COUNTS[attempt.settings.timed_steps];
  const lastSteps = lastSolve ? stepTimes(lastSolve) : [];

  const atRest = lastSolve ? formatResult(lastSolve, decimals) : formatTime(0, decimals);
  const below = lastSolve ? (
    <>
      {lastSteps.length > 0 && (
        <StepRow count={lastSteps.length} times={lastSteps} decimals={decimals} />
      )}
      <div className={cx(styles.result, isRecord && styles.record)}>{result}</div>
    </>
  ) : (
    <div className={styles.hint}>
      {hint ||
        (isTyping ? (
          t`Type your time, such as 12.34 or 1234.`
        ) : (
          <StartHint inspects={inspects} puzzle={puzzle} />
        ))}
    </div>
  );

  return (
    <main className={styles.page}>
      <h1 className="visually-hidden">{title}</h1>
      <section
        aria-label={t`Solve timer`}
        data-ground="mat"
        className={styles.mat}
        {...surfaceProps}
      >
        <Scramble
          scramble={scramble}
          puzzle={puzzle}
          needsReload={needsReload}
          dimmed={isChoosing}
          hasSettings={hasSettings}
          isTyping={isTyping}
          onTyping={(isTyped) => useTimeEntry.setState({ isTyped })}
          onNext={next}
          canSkip={canSkip}
          progress={isTyping ? null : cube.progress}
          tool={<DeviceTool puzzle={puzzle} />}
        />
        <div className={cx(styles.stage, isTyping && styles.typing)}>
          {isTyping ? (
            <TypedTime atRest={atRest} isRecord={isRecord} decimals={decimals} onSave={saveTyped}>
              {below}
            </TypedTime>
          ) : (
            <>
              <Clock
                phase={phase}
                atRest={atRest}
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
                  inspecting ? (
                    <InspectionNotes call={call} hidden={isHeld} onCancel={cancelInspection} />
                  ) : (
                    running &&
                    stepCount > 1 && (
                      <StepRow count={stepCount} times={lengthsOf(stepEnds)} decimals={shown} />
                    )
                  )
                }
              />
              {/* For those who cannot hold a key or the screen; it is seen once it has the focus. */}
              <Button
                kind="secondary"
                size="small"
                aria-disabled={!running && (moves === null || waitsForDevice)}
                className={styles.start}
                onClick={onToggleClick}
              >
                {running
                  ? stepEnds.length + 1 < stepCount
                    ? t`End step`
                    : t`Stop solve`
                  : inspects && !inspecting
                    ? t`Start inspection`
                    : t`Start solve`}
              </Button>
              {below}
            </>
          )}
        </div>
        <div className={cx(styles.check, moves === null && styles.unknown)}>
          {!lastSolve && (
            <p>
              <Trans>Check your scramble: green in front, white on top.</Trans>
            </p>
          )}
          <CubeNet
            state={(moves && scrambledCube(moves, puzzle)) || solvedPuzzle(puzzle)}
            className={styles.net}
          />
        </div>
        <p role="status" className="visually-hidden">
          {!running &&
            lastSolve &&
            (isTyping ? t`Your time is ${lastTime}` : t`Stopped at ${lastTime}`)}
        </p>
      </section>
      <aside aria-label={sheetLabel} data-ground="sheet" className={styles.sheet}>
        <div className={styles.sheetContent}>{sheet}</div>
      </aside>
    </main>
  );
}
