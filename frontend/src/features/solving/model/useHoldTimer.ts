import {
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  type RefObject,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
} from 'react';

/** ready → holding (too short to start) → armed (starts on release) → running → ready */
export type TimerPhase = 'ready' | 'holding' | 'armed' | 'running';

/** The design's default hold duration. */
export const HOLD_MS = 300;

const CONTROLS = 'a, button, input, select, textarea, [contenteditable]';

interface HoldTimerOptions {
  /** The surface that is held on a touch screen. Its controls are left alone. */
  surfaceRef: RefObject<HTMLElement | null>;
  /** The timer cannot be started, for example while a dialog is open. */
  disabled: boolean;
  /** Receives the measured time in whole milliseconds. */
  onFinish: (durationMs: number) => void;
}

/**
 * Measures a solve: hold the spacebar or the touch surface, release to start,
 * and press any key, touch the screen or click to stop.
 *
 * Times come from the input events, not from when their handlers run, so a
 * busy page does not make a solve longer.
 */
export function useHoldTimer({ surfaceRef, disabled, onFinish }: HoldTimerOptions) {
  const [phase, setPhase] = useState<TimerPhase>('ready');
  const [startedAt, setStartedAt] = useState(0);
  // The phase as the events see it: two of them can come before a render.
  const current = useRef<TimerPhase>('ready');
  const start = useRef(0);
  const holdTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  // The press that held or stopped the timer must not also click what the page
  // then shows under it.
  const ownsPress = useRef(false);
  // The same for the spacebar: Firefox clicks a focused button on keyup,
  // whatever happened to the keydown.
  const ownsSpace = useRef(false);

  function move(next: TimerPhase) {
    clearTimeout(holdTimer.current);
    current.current = next;
    setPhase(next);
  }

  function hold() {
    if (disabled || current.current !== 'ready') return false;
    move('holding');
    holdTimer.current = setTimeout(() => move('armed'), HOLD_MS);
    return true;
  }

  function begin(time: number) {
    start.current = time;
    setStartedAt(time);
    move('running');
  }

  function release(time: number) {
    if (current.current === 'armed') begin(time);
    else if (current.current === 'holding') move('ready');
  }

  function cancel() {
    if (current.current === 'holding' || current.current === 'armed') move('ready');
  }

  function stop(time: number) {
    if (current.current !== 'running') return;
    move('ready');
    onFinish(Math.max(0, Math.floor(time - start.current)));
  }

  const handleKeyDown = useEffectEvent((event: KeyboardEvent, focusedByPointer: boolean) => {
    if (current.current === 'running') {
      // Leave the browser's and the system's shortcuts alone.
      if (event.ctrlKey || event.altKey || event.metaKey) return;
      // Also a repeated Enter, which would click a focused button again.
      event.preventDefault();
      if (event.code === 'Space') ownsSpace.current = true;
      if (!event.repeat) stop(event.timeStamp);
      return;
    }
    if (event.code !== 'Space' || disabled) return;
    // Behind the open navigation of a small screen.
    if (surfaceRef.current?.checkVisibility?.() === false) return;
    // Space presses a control reached with Tab. After a click it is meant for
    // the timer, although the clicked button still has the focus. So it is on a
    // link, which Space does not press: the one that led here keeps the focus.
    // The control gives it up, because the browser outlines it once a key is
    // pressed.
    const control = event.target instanceof Element ? event.target.closest(CONTROLS) : null;
    if (control && !control.matches('a') && !focusedByPointer) return;
    if (control instanceof HTMLElement) control.blur();
    event.preventDefault();
    ownsSpace.current = true;
    if (!event.repeat) hold();
  });

  const handleKeyUp = useEffectEvent((event: KeyboardEvent) => {
    if (event.code !== 'Space' || !ownsSpace.current) return;
    ownsSpace.current = false;
    event.preventDefault();
    release(event.timeStamp);
  });

  const handlePointerDown = useEffectEvent((event: PointerEvent) => {
    ownsPress.current = current.current === 'running' && event.button === 0;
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
    cancel();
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
    phase,
    /** When the running solve began, on the clock of performance.now(). */
    startedAt,
    surfaceProps: {
      onPointerDown: (event: ReactPointerEvent) => {
        if (event.pointerType === 'mouse' || !event.isPrimary || ownsPress.current) return;
        if (event.target instanceof Element && event.target.closest(`${CONTROLS}, [data-no-hold]`))
          return;
        if (hold()) ownsPress.current = true;
      },
      // Holding a finger down would open the browser's menu.
      onContextMenu: (event: ReactMouseEvent) => {
        if (current.current !== 'ready') event.preventDefault();
      },
    },
    /** For a button that starts and stops without holding. */
    onToggleClick: (event: ReactMouseEvent) => {
      // Assistive technology may press the pointer as well, which has stopped it.
      if (ownsPress.current) return;
      if (current.current === 'running') stop(event.timeStamp);
      else if (!disabled) begin(event.timeStamp);
    },
  };
}
