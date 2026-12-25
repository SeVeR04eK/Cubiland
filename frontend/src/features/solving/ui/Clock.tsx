import { type CSSProperties, type ReactNode, useEffectEvent, useLayoutEffect, useRef } from 'react';

import { cx } from '@/shared/lib/cx';

import { clockParts, clockWidth } from '../lib/clockParts';
import type { TimerPhase } from '../model/useHoldTimer';
import styles from './Clock.module.css';
import { Glide } from './Glide';

interface ClockProps {
  phase: TimerPhase;
  /** What it shows between two attempts. */
  atRest: string;
  /** The same without a penalty, which must not move what is below the clock. */
  measured?: string;
  /** What it shows while it is held: where the solve begins. */
  zero: string;
  /** Yellow, for a personal best. */
  isRecord?: boolean;
  /** What it shows during an attempt; from is on the clock of performance.now(). */
  live?: { from: number; format: (ms: number) => string };
  /** What the inspection adds around the time. */
  above?: ReactNode;
  below?: ReactNode;
}

const RESTING: TimerPhase[] = ['ready', 'pressed'];

/**
 * The large time. From the moment it is held or the inspection begins until the
 * solve ends it has the whole screen, and that turns green when letting go starts
 * the solve. The time glides to the middle of the screen and back, and stays there
 * in between, whatever stands around it.
 */
export function Clock({
  phase,
  atRest,
  measured = atRest,
  zero,
  isRecord = false,
  live,
  above,
  below,
}: ClockProps) {
  const clockRef = useRef<HTMLParagraphElement>(null);
  const alone = !RESTING.includes(phase);
  return (
    // Keeps its place on the page while the time is not in it.
    <div className={styles.place} style={sizeOf(measured)}>
      <div className={cx(styles.backdrop, alone && styles.shown, phase === 'armed' && styles.go)} />
      <Glide alone={alone} target={clockRef}>
        <div className={cx(styles.content, alone && styles.alone)}>
          {above}
          <p
            ref={clockRef}
            role="timer"
            data-phase={phase}
            className={cx(styles.clock, isRecord && !alone && styles.record)}
          >
            {live ? (
              <LiveTime key={live.from} {...live} />
            ) : alone ? (
              <Time text={zero} />
            ) : (
              <Time text={atRest} measured={measured} />
            )}
          </p>
          {below}
        </div>
      </Glide>
    </div>
  );
}

/** The size at which each of them has room. */
const sizeOf = (...texts: string[]) =>
  ({ '--clock-width': Math.max(...texts.map(clockWidth)) }) as CSSProperties;

/**
 * A time that does not run. Each digit has a cell of its own, as in LiveTime, so
 * that they stay where they are when the clock starts and stops.
 */
function Time({ text, measured = text }: { text: string; measured?: string }) {
  const { whole } = clockParts(text);
  return (
    <span className={styles.time} style={sizeOf(text, measured)}>
      {[...text].map((character, index) => (
        <span key={index} className={cellClass(character, index >= whole.length)}>
          {character}
        </span>
      ))}
    </span>
  );
}

/**
 * The time since then. It is written to the page directly, once for every frame.
 * The figures of equal width that the font has are drawn differently, so the
 * cells give each digit the same width.
 */
function LiveTime({ from, format }: NonNullable<ClockProps['live']>) {
  const ref = useRef<HTMLSpanElement>(null);
  const shown = useRef('');

  const update = useEffectEvent(() => {
    const clock = ref.current;
    const text = format(Math.max(0, performance.now() - from));
    if (!clock || text === shown.current) return;
    if (text.length === shown.current.length) {
      [...text].forEach((character, index) => {
        if (character !== shown.current[index]) clock.children[index]!.textContent = character;
      });
    } else {
      clock.replaceChildren(...cellsOf(text));
      clock.style.setProperty('--clock-width', String(clockWidth(text)));
    }
    shown.current = text;
  });

  useLayoutEffect(() => {
    let frame = requestAnimationFrame(function tick() {
      update();
      frame = requestAnimationFrame(tick);
    });
    update();
    return () => cancelAnimationFrame(frame);
  }, []);

  return <span ref={ref} className={styles.time} />;
}

function cellsOf(text: string): HTMLSpanElement[] {
  const { whole } = clockParts(text);
  return [...text].map((character, index) => {
    const cell = document.createElement('span');
    cell.textContent = character;
    cell.className = cellClass(character, index >= whole.length);
    return cell;
  });
}

const cellClass = (character: string, isFraction: boolean) =>
  cx(/\d/.test(character) && styles.digit, isFraction && styles.fraction);
