import {
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
} from 'react';

import type { TimerSettings } from '@/features/settings';

import type { Penalty } from '../api/types';
import { inspectionPenalty } from '../lib/inspection';
import { STEP_COUNTS } from '../lib/steps';

/**
 * ready → holding (too short to start) → armed (starts on release) → running → ready
 *
 * With inspection, a first press comes before that:
 * ready → pressed (inspects on release) → inspecting → holding → …
 */
export type TimerPhase = 'ready' | 'pressed' | 'inspecting' | 'holding' | 'armed' | 'running';

interface Attempt {
  phase: TimerPhase;
  /** Those the attempt began with. A change counts from the next one. */
  settings: TimerSettings;
  /** When its inspection began; null without one and once the solve runs. */
  inspectedFrom: number | null;
  /** When the solve began. */
  startedAt: number;
  /** When its finished steps ended, in whole milliseconds since then. */
  stepEnds: number[];
  /** For starting too late after the inspection. */
  penalty: Penalty;
}

export interface FinishedAttempt {
  /** The measured time in whole milliseconds, without the penalty. */
  durationMs: number;
  /** When each step but the last one ended. Empty if only the solve is timed. */
  stepEnds: number[];
  penalty: Penalty;
  settings: TimerSettings;
  /** The moves of the solve as text, if a connected cube has told them. */
  solution?: string;
}

/** What a connected timer or cube has measured. */
type MeasuredSolve = Pick<FinishedAttempt, 'durationMs' | 'stepEnds' | 'solution'>;

/** Hands that come down on several keys are one press. No step is this short. */
const SHORTEST_STEP_MS = 100;

const FIELDS = 'input, select, textarea, [contenteditable]';
const CONTROLS = `a, button, ${FIELDS}`;

/** The spacebar belongs to the buttons of an open dialog, however they got the focus. */
const isBehindDialog = () => document.querySelector('dialog[open]') !== null;

interface HoldTimerOptions {
  settings: TimerSettings;
  /** The timer cannot be started, for example while a dialog is open. */
  disabled: boolean;
  /**
   * A connected timer or cube starts and stops the clock. The spacebar and the screen then
   * only begin the inspection, and can still stop a solve.
   */
  hasDevice?: boolean;
  /** The inspection has to wait, because the connected cube is not scrambled yet. */
  isUnscrambled?: boolean;
  /** Called while the input that began the inspection is handled. */
  onInspect: (settings: TimerSettings) => void;
  onFinish: (attempt: FinishedAttempt) => void;
}

/**
 * Measures a solve: hold the spacebar or the touch surface, release to start,
 * and press any key, touch the screen or click to stop. The settings decide how
 * long to hold, what stops it, and whether a press starts an inspection first.
 * They can also divide the solve into steps: then each press ends a step, and only
 * that of the last one stops the timer.
 *
 * Times come from the input events, not from when their handlers run, so a
 * busy page does not make a solve longer.
 */
export function useHoldTimer({
  settings,
  disabled,
  hasDevice = false,
  isUnscrambled = false,
  onInspect,
  onFinish,
}: HoldTimerOptions) {
  const [attempt, setAttempt] = useState<Attempt>({
    phase: 'ready',
    settings,
    inspectedFrom: null,
    startedAt: 0,
    stepEnds: [],
    penalty: 'NONE',
  });
  // The attempt as the events see it: two of them can come before a render.
  const current = useRef(attempt);
  const holdTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  // The press that held or stopped the timer must not also click what the page
  // then shows under it.
  const ownsPress = useRef(false);
  // The same for the spacebar: Firefox clicks a focused button on keyup,
  // whatever happened to the keydown.
  const ownsSpace = useRef(false);

  function move(phase: TimerPhase, changes?: Partial<Attempt>) {
    clearTimeout(holdTimer.current);
    current.current = { ...current.current, ...changes, phase };
    setAttempt(current.current);
  }

  function reset() {
    move('ready', { inspectedFrom: null });
  }

  /** Whether a press begins the inspection while a device is connected. */
  function canInspect() {
    return current.current.phase === 'ready' && settings.inspection !== 'OFF' && !isUnscrambled;
  }

  /** The spacebar goes down, or a finger. */
  function press() {
    const { phase } = current.current;
    if (disabled || (phase !== 'ready' && phase !== 'inspecting')) return false;
    if (hasDevice && !canInspect()) return false;
    if (phase === 'ready' && settings.inspection !== 'OFF') {
      move('pressed', { settings });
      return true;
    }
    move('holding', phase === 'ready' ? { settings } : undefined);
    const holdMs = current.current.settings.hold_duration_ms;
    if (holdMs === 0) move('armed');
    else holdTimer.current = setTimeout(() => move('armed'), holdMs);
    return true;
  }

  function inspect(time: number) {
    move('inspecting', { inspectedFrom: time });
    onInspect(current.current.settings);
  }

  function begin(time: number) {
    const { inspectedFrom, settings: chosen } = current.current;
    move('running', {
      startedAt: time,
      stepEnds: [],
      inspectedFrom: null,
      penalty: inspectedFrom === null ? 'NONE' : inspectionPenalty(chosen, time - inspectedFrom),
    });
  }

  function release(time: number) {
    const { phase } = current.current;
    if (phase === 'pressed') inspect(time);
    // What the hands on a connected timer hold, no key or finger lets go.
    else if (hasDevice) return;
    else if (phase === 'armed') begin(time);
    else cancelHold();
  }

  /** The inspection goes on, as its time does. */
  function cancelHold() {
    const { phase, inspectedFrom } = current.current;
    if (phase === 'pressed' || phase === 'holding' || phase === 'armed') {
      move(inspectedFrom === null ? 'ready' : 'inspecting');
    }
  }

  /** Ends the step, and with the last one the solve. */
  function stop(time: number) {
    const { phase, startedAt, stepEnds, penalty, settings: chosen } = current.current;
    if (phase !== 'running') return;
    const durationMs = Math.max(0, Math.floor(time - startedAt));
    // A device measures the steps itself, or not at all.
    const steps = hasDevice ? 1 : STEP_COUNTS[chosen.timed_steps];
    if (steps > 1 && durationMs - (stepEnds.at(-1) ?? 0) < SHORTEST_STEP_MS) return;
    if (stepEnds.length + 1 < steps) {
      move('running', { stepEnds: [...stepEnds, durationMs] });
      return;
    }
    reset();
    onFinish({ durationMs, stepEnds, penalty, settings: chosen });
  }

  /** For what a connected device reports. It decides itself when a solve begins and ends. */
  const device = {
    /** Hands are on the timer; with `armed`, letting go starts it. */
    hold(armed: boolean) {
      const { phase } = current.current;
      if (disabled || phase === 'running' || isBehindDialog()) return;
      move(armed ? 'armed' : 'holding', current.current.inspectedFrom === null ? { settings } : {});
    },
    letGo: cancelHold,
    /** The button of the timer begins the inspection. */
    inspect(time: number) {
      if (disabled || isBehindDialog() || !canInspect()) return;
      move('pressed', { settings });
      inspect(time);
    },
    /** Returns whether the solve has begun. */
    start(time: number): boolean {
      const { phase, inspectedFrom } = current.current;
      if (disabled || phase === 'running' || isBehindDialog()) return false;
      if (inspectedFrom === null) move(phase, { settings });
      begin(time);
      return true;
    },
    isRunning: () => current.current.phase === 'running',
    /** Asks for what was measured with the settings that the solve began with. */
    stop(measure: (settings: TimerSettings) => MeasuredSolve) {
      const { phase, penalty, settings: chosen } = current.current;
      if (phase !== 'running') return;
      reset();
      onFinish({ ...measure(chosen), penalty, settings: chosen });
    },
  };

  const handleKeyDown = useEffectEvent((event: KeyboardEvent, focusedByPointer: boolean) => {
    const { phase, inspectedFrom, settings: chosen } = current.current;
    if (phase === 'running') {
      // Leave the browser's and the system's shortcuts alone.
      if (event.ctrlKey || event.altKey || event.metaKey) return;
      // Also a repeated Enter, which would click a focused button again.
      event.preventDefault();
      if (event.code === 'Space') ownsSpace.current = true;
      const stops = chosen.stop_trigger === 'ANY_KEY' || event.code === 'Space';
      if (stops && !event.repeat) stop(event.timeStamp);
      return;
    }
    if (inspectedFrom !== null) {
      if (event.key === 'Escape') {
        event.preventDefault();
        reset();
        return;
      }
      // The Enter that began the inspection must not start the solve as well.
      if (event.key === 'Enter' && event.repeat) event.preventDefault();
    }
    if (event.code !== 'Space' || disabled || isBehindDialog()) return;
    // Space writes in a field, and presses a control reached with Tab. After a
    // click it is meant for the timer, although the clicked button still has the
    // focus. So it is on a link, which Space does not press: the one that led
    // here keeps the focus. The control gives it up, because the browser
    // outlines it once a key is pressed.
    const control = event.target instanceof Element ? event.target.closest(CONTROLS) : null;
    if (control?.matches(FIELDS)) return;
    if (control && !control.matches('a') && !focusedByPointer) return;
    if (control instanceof HTMLElement) control.blur();
    event.preventDefault();
    ownsSpace.current = true;
    if (!event.repeat) press();
  });

  const handleKeyUp = useEffectEvent((event: KeyboardEvent) => {
    if (event.code !== 'Space' || !ownsSpace.current) return;
    ownsSpace.current = false;
    event.preventDefault();
    release(event.timeStamp);
  });

  const handlePointerDown = useEffectEvent((event: PointerEvent) => {
    const { phase, settings: chosen } = current.current;
    ownsPress.current =
      phase === 'running' &&
      event.button === 0 &&
      (chosen.stop_trigger === 'ANY_KEY' || event.pointerType !== 'mouse');
    if (ownsPress.current) stop(event.timeStamp);
  });

  const handlePointerUp = useEffectEvent((event: PointerEvent) => {
    if (event.pointerType !== 'mouse' && event.isPrimary) release(event.timeStamp);
  });

  const handleTouchEnd = useEffectEvent((event: TouchEvent) => {
    if (ownsPress.current && event.cancelable) event.preventDefault();
    ownsPress.current = false;
  });

  const handleInterruption = useEffectEvent(() => {
    ownsPress.current = false;
    ownsSpace.current = false;
    cancelHold();
  });

  useEffect(() => {
    let focusedByPointer = false;
    const listeners = new AbortController();
    const { signal } = listeners;

    window.addEventListener(
      'keydown',
      (event) => {
        if (event.key === 'Tab') focusedByPointer = false;
        handleKeyDown(event, focusedByPointer);
      },
      { signal },
    );
    window.addEventListener('keyup', (event) => handleKeyUp(event), { signal });
    window.addEventListener(
      'pointerdown',
      (event) => {
        focusedByPointer = true;
        handlePointerDown(event);
      },
      // Before the surface below, which must not be held by the press that stops.
      { signal, capture: true },
    );
    window.addEventListener('pointerup', (event) => handlePointerUp(event), { signal });
    window.addEventListener('pointercancel', () => handleInterruption(), { signal });
    window.addEventListener('touchend', (event) => handleTouchEnd(event), {
      signal,
      passive: false,
    });
    // Comes after the click of the button below, which ends the press.
    window.addEventListener('click', () => (ownsPress.current = false), { signal });
    // The release would go unnoticed in another window.
    window.addEventListener('blur', () => handleInterruption(), { signal });

    return () => {
      listeners.abort();
      clearTimeout(holdTimer.current);
    };
  }, []);

  return {
    /** The attempt under way. Its times are on the clock of performance.now(). */
    attempt,
    device,
    cancelInspection: reset,
    /** For the surface that is held on a touch screen. Its controls are left alone. */
    surfaceProps: {
      onPointerDown: (event: ReactPointerEvent) => {
        if (event.pointerType === 'mouse' || !event.isPrimary || ownsPress.current) return;
        if (event.target instanceof Element && event.target.closest(`${CONTROLS}, [data-no-hold]`))
          return;
        if (press()) ownsPress.current = true;
      },
      // Holding a finger down would open the browser's menu.
      onContextMenu: (event: ReactMouseEvent) => {
        if (current.current.phase !== 'ready') event.preventDefault();
      },
    },
    /** For a button that starts and stops without holding. */
    onToggleClick: (event: ReactMouseEvent) => {
      // Assistive technology may press the pointer as well, which has stopped it.
      if (ownsPress.current) return;
      const { phase } = current.current;
      if (phase === 'running') {
        stop(event.timeStamp);
      } else if (!disabled && (!hasDevice || canInspect())) {
        if (phase === 'ready') move('ready', { settings });
        if (phase === 'ready' && settings.inspection !== 'OFF') inspect(event.timeStamp);
        else begin(event.timeStamp);
      }
    },
  };
}
