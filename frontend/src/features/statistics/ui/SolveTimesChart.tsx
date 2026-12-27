import { ph, plural, t } from '@lingui/core/macro';
import { type PointerEvent, useEffect, useLayoutEffect, useRef, useState } from 'react';

import { type Decimals, formatTime } from '@/features/solving';
import { cx } from '@/shared/lib/cx';
import { formatClock, formatRecentDateTime, formatRecentDay } from '@/shared/lib/formatDate';
import { usePhoneLayout } from '@/shared/lib/usePhoneLayout';

import type { TrendPoint } from '../api/trends';
import { AVERAGES } from '../lib/averages';
import { formatTick, labelledPoints, timeTicks, usualTimes } from '../lib/chart';
import { useHiddenLines } from '../model/hiddenLines';
import { type ChartLine, ChartLines } from './ChartLines';
import styles from './SolveTimesChart.module.css';

/** Where everything stands, in pixels. The lines leave room for the text on both sides. */
const LARGE = { height: 350, left: 64, right: 8, inset: 8 };
const PHONE = { height: 270, left: 40, right: 8, inset: 8 };
/** The highest and the lowest line, and the dates below them. */
const levelsOf = (height: number) => ({
  top: 21.4 + 0.02 * height,
  bottom: 0.893 * height - 28.5,
  days: height - 10,
});
const BEST = 16;
/** About how wide a letter of the labels is. */
const LETTER = 7.5;
interface SolveTimesChartProps {
  /** Oldest first, with at least one time. */
  points: TrendPoint[];
  /** The fastest solve among them. */
  best: number;
  /** The mean of all of them. */
  mean: number;
  decimals: Decimals;
  height?: number;
  /** What the picture shows, if these are not the user's own solves. */
  label?: string;
  className?: string;
}

function useWidth() {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(1280);
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element || !('ResizeObserver' in window)) return;
    // Before the first paint, so that nothing moves.
    if (element.clientWidth > 0) setWidth(element.clientWidth);
    const observer = new ResizeObserver(([entry]) => {
      if (entry) setWidth(Math.max(240, Math.round(entry.contentRect.width)));
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return { ref, width };
}

/** "11 Nov · 10:42", or from when to when for several solves. */
function periodOf({ first_solved_at, last_solved_at }: TrendPoint): string {
  const first = formatRecentDateTime(first_solved_at);
  const last = formatRecentDateTime(last_solved_at);
  if (first === last) return first;
  return formatRecentDay(first_solved_at) === formatRecentDay(last_solved_at)
    ? `${first} – ${formatClock(last_solved_at)}`
    : `${first} – ${last}`;
}

/** Joined from point to point, with a gap where there is no time. */
function pathOf(
  times: readonly (number | null)[],
  x: (index: number) => number,
  y: (ms: number) => number,
): string {
  let path = '';
  times.forEach((time, index) => {
    if (time === null) return;
    const continues = (times[index - 1] ?? null) !== null;
    // One without neighbours is a dot, which needs a length, even of nothing.
    path += `${continues ? 'L' : 'M'}${x(index).toFixed(1)} ${y(time).toFixed(1)}${continues ? '' : 'h0'}`;
  });
  return path;
}

/**
 * Every solve as a sticker, from the oldest to the newest, with a line for each
 * average and a dashed one for the mean of all. Each line can be hidden. Solves
 * stand at equal distances, because days without any would press the others
 * together. With more than 100 solves a sticker is the mean of several in a row.
 */
export function SolveTimesChart({
  points,
  best,
  mean,
  decimals,
  height,
  label,
  className,
}: SolveTimesChartProps) {
  const { ref, width } = useWidth();
  const isPhone = usePhoneLayout();
  const [active, setActive] = useState<number | null>(null);
  const hidden = useHiddenLines((state) => state.hidden);

  const place = isPhone ? PHONE : LARGE;
  const box = { ...place, height: height ?? place.height, ...levelsOf(height ?? place.height) };
  const dot = isPhone ? 6 : 9;
  // Only those with a time somewhere have a line.
  const averages = AVERAGES.map(({ name, label }) => ({
    name,
    label,
    color: `var(--average-${name})`,
    times: points.map((point) => point[name]?.time_ms ?? null),
  })).filter(({ times }) => times.some((time) => time !== null));

  // With the hidden lines, so that nothing moves when one of them is shown.
  const ticks = timeTicks(
    usualTimes(
      [
        best,
        mean,
        ...averages.flatMap(({ times }) => times),
        ...points.map(({ mean_ms }) => mean_ms),
      ].filter((time) => time !== null),
    ),
  );
  const [low, high] = [ticks[0]!, ticks.at(-1)!];
  const times = ticks.map((tick) => formatTick(tick, ticks[1]! - low));
  const left = Math.max(box.left, 10 + LETTER * Math.max(...times.map(({ length }) => length)));
  const right = width - box.right;
  // A time above the scale stands over its highest line.
  const y = (ms: number) =>
    ms > high ? box.top - 8 : box.bottom - ((ms - low) / (high - low)) * (box.bottom - box.top);
  const start = left + box.inset;
  const pitch = (right - box.inset - start) / Math.max(1, points.length - 1);
  const x = (index: number) => start + index * pitch;

  const dates = points.map(({ first_solved_at }) => formatRecentDay(first_solved_at));
  const isOneDay = new Set(dates).size === 1;
  const labels = isOneDay
    ? points.map(({ first_solved_at }) => formatClock(first_solved_at))
    : dates;
  const days = labelledPoints(labels, isPhone ? 3 : 6)
    .map((index) => {
      const length = labels[index]!.length * LETTER;
      // The last one ends with the chart.
      const from = Math.min(x(index) - 6, width - length);
      return { index, from, to: from + length };
    })
    .filter(({ from }, place, all) => place === 0 || from >= all[place - 1]!.to + 8);

  const bestIndex = points.findIndex(({ best_ms }) => best_ms === best);
  const [bestX, bestY] = [x(bestIndex), y(best)];
  const isBestAtStart = bestX < left + 80;

  function point(event: PointerEvent<SVGSVGElement>) {
    const { left } = event.currentTarget.getBoundingClientRect();
    const index = Math.round((event.clientX - left - start) / pitch);
    setActive(Math.min(points.length - 1, Math.max(0, index)));
  }
  const shown = active === null ? undefined : points[active];
  const isShown = shown !== undefined;
  // It covers a part of the chart, so it can be closed without moving the pointer.
  useEffect(() => {
    if (!isShown) return;
    const close = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setActive(null);
    };
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, [isShown]);
  const lastAverage = points.at(-1)?.ao12?.time_ms;
  const lines: ChartLine[] = [
    ...averages.map(({ name, label, color }) => ({
      name,
      label,
      color,
      time: (shown ?? points.at(-1))?.[name]?.time_ms,
    })),
    { name: 'mean', label: t`Mean`, color: 'var(--ink)', time: mean },
  ];

  return (
    <div className={cx(styles.chart, className)}>
      <div ref={ref} className={styles.plot}>
        <svg
          role="img"
          aria-label={
            label ??
            [
              t`Your times from ${ph({ first: dates[0]! })} to ${ph({ last: dates.at(-1)! })}, the fastest ${ph({ time: formatTime(best, decimals) })}.`,
              lastAverage && t`The average of 12 is now ${formatTime(lastAverage, decimals)}.`,
              t`The history lists every solve.`,
            ]
              .filter(Boolean)
              .join(' ')
          }
          width={width}
          height={box.height}
          onPointerDown={point}
          onPointerMove={point}
          onPointerLeave={() => setActive(null)}
          onPointerCancel={() => setActive(null)}
        >
          {/* The whole picture answers to the pointer. */}
          <rect width={width} height={box.height} fill="transparent" />
          {ticks.map((tick, index) => (
            <g key={tick}>
              <line
                x1={left}
                x2={right}
                y1={y(tick)}
                y2={y(tick)}
                className={index === 0 ? styles.floor : styles.grid}
              />
              <text x={0} y={y(tick)} className={styles.label}>
                {times[index]}
              </text>
            </g>
          ))}
          {days.map(({ index, from }) => (
            <text key={index} x={from} y={box.days} className={styles.label}>
              {labels[index]}
            </text>
          ))}
          {active !== null && (
            <line
              x1={x(active)}
              x2={x(active)}
              y1={box.top}
              y2={box.bottom}
              className={styles.pointer}
            />
          )}
          {points.map(({ mean_ms }, index) =>
            mean_ms !== null && mean_ms > high ? (
              <path
                key={index}
                d={`M${x(index) - 5} ${box.top - 5}l5 -8l5 8z`}
                className={cx(styles.solve, index === active && styles.active)}
              />
            ) : mean_ms === null ? (
              <path
                key={index}
                d={`M${x(index) - 4} ${box.top - 12.4}l8 8m0 -8l-8 8`}
                className={styles.dnf}
              />
            ) : (
              // The fastest one has its own sticker.
              !(index === bestIndex && mean_ms === best) && (
                <rect
                  key={index}
                  x={x(index) - dot / 2}
                  y={y(mean_ms) - dot / 2}
                  width={dot}
                  height={dot}
                  rx={isPhone ? 1.5 : 2}
                  className={cx(styles.solve, index === active && styles.active)}
                />
              )
            ),
          )}
          <path
            d={`M${left} ${y(mean)}H${right}`}
            className={cx(styles.line, styles.mean, hidden.includes('mean') && styles.hidden)}
          />
          {/* The shorter ones, which move more, over the longer ones. */}
          {averages.toReversed().map(({ name, color, times }) => (
            <path
              key={name}
              d={pathOf(times, x, y)}
              stroke={color}
              className={cx(styles.line, hidden.includes(name) && styles.hidden)}
            />
          ))}
          {/* The points can be a moment behind the fastest solve. */}
          {bestIndex >= 0 && (
            <>
              <rect
                x={bestX - BEST / 2}
                y={bestY - BEST / 2}
                width={BEST}
                height={BEST}
                rx={3}
                className={styles.best}
              />
              <text
                x={isBestAtStart ? bestX + 20 : bestX - 20}
                y={bestY + 1}
                textAnchor={isBestAtStart ? 'start' : 'end'}
                className={styles.bestLabel}
              >
                {formatTime(best, decimals)}
              </text>
            </>
          )}
        </svg>
        {shown && active !== null && (
          <div
            aria-hidden="true"
            data-ground="mat"
            className={styles.tooltip}
            style={
              // Beside the point, on the side with more room.
              x(active) > width / 2
                ? { right: width - x(active) + 14, maxWidth: x(active) - 14 }
                : { left: x(active) + 14, maxWidth: width - x(active) - 14 }
            }
          >
            <strong>{shown.mean_ms === null ? 'DNF' : formatTime(shown.mean_ms, decimals)}</strong>
            {shown.solve_count > 1 && (
              <span>
                {plural(shown.solve_count, { one: 'Mean of # solve', other: 'Mean of # solves' })}
                {shown.dnf_count > 0 && `, ${shown.dnf_count} DNF`}
              </span>
            )}
            <span>{periodOf(shown)}</span>
          </div>
        )}
      </div>
      <ChartLines
        lines={lines}
        hidden={hidden}
        when={shown ? formatRecentDay(shown.last_solved_at) : t`Latest`}
        decimals={decimals}
      />
    </div>
  );
}
