import { type PointerEvent, useEffect, useRef, useState } from 'react';

import type { Decimals } from '@/features/solving';
import { formatClock, formatRecentDateTime, formatRecentDay } from '@/shared/lib/formatDate';

import type { TrendPoint } from '../api/trends';
import { formatDuration, formatTick, spread, timeTicks } from '../lib/chart';
import styles from './SolveTimesChart.module.css';

const TOP = 12;
const PLOT_HEIGHT = 216;
const BOTTOM = TOP + PLOT_HEIGHT;
const HEIGHT = BOTTOM + 40;
/** Room for the times of the axis. */
const LEFT = 64;
/** Before the width is measured. */
const DEFAULT_WIDTH = 800;
const LABEL_WIDTH = 116;

interface SolveTimesChartProps {
  /** Oldest first, with at least one time. */
  points: TrendPoint[];
  /** How precise the times are shown. */
  decimals: Decimals;
  /** The mean of all solves with a time. */
  mean: number;
}

function useWidth() {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(DEFAULT_WIDTH);
  useEffect(() => {
    if (!ref.current || !('ResizeObserver' in window)) return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry) setWidth(Math.max(240, Math.round(entry.contentRect.width)));
    });
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);
  return { ref, width };
}

const dayRange = (first: string, last: string) =>
  [...new Set([formatRecentDay(first), formatRecentDay(last)])].join(' – ');

/** "11 Nov · 10:42", or from when to when for several solves. */
function periodOf({ first_solved_at, last_solved_at }: TrendPoint): string {
  const first = formatRecentDateTime(first_solved_at);
  const last = formatRecentDateTime(last_solved_at);
  if (first === last) return first;
  return formatRecentDay(first_solved_at) === formatRecentDay(last_solved_at)
    ? `${first} – ${formatClock(last_solved_at)}`
    : `${first} – ${last}`;
}

const dnfs = (count: number) => `${count} ${count === 1 ? 'DNF' : 'DNFs'}`;

/**
 * Solve times from the oldest to the newest. Solves stand at equal distances,
 * because days without any would press the others together. With more than 100
 * solves a point is the mean of several in a row.
 */
export function SolveTimesChart({ points, mean, decimals }: SolveTimesChartProps) {
  const { ref, width } = useWidth();
  const [active, setActive] = useState<number | null>(null);

  const first = points[0]!;
  const last = points.at(-1)!;
  const grouped = points.some((point) => point.solve_count > 1);
  // The last point can have fewer solves than the others.
  const perPoint =
    last.solve_count < first.solve_count ? `up to ${first.solve_count}` : first.solve_count;
  const days = dayRange(first.first_solved_at, last.last_solved_at);

  const personalBest = Math.min(...points.map((point) => point.best_ms ?? Infinity));
  const personalBestIndex = points.findIndex((point) => point.best_ms === personalBest);
  const allDnf = points.some((point) => point.mean_ms === null);

  const ticks = timeTicks([
    mean,
    personalBest,
    ...points.flatMap((point) => (point.mean_ms === null ? [] : [point.mean_ms])),
  ]);
  const [low, high] = [ticks[0]!, ticks.at(-1)!];
  const y = (ms: number) => BOTTOM - ((ms - low) / (high - low)) * PLOT_HEIGHT;
  const band = (width - LEFT) / points.length;
  const x = (index: number) => LEFT + (index + 0.5) * band;

  // A DNF has no time, so the line is broken there.
  let line = '';
  points.forEach(({ mean_ms }, index) => {
    if (mean_ms === null) return;
    const continues = index > 0 && points[index - 1]!.mean_ms !== null;
    line += `${continues ? 'L' : 'M'}${x(index).toFixed(1)} ${y(mean_ms).toFixed(1)}`;
  });
  const isAlone = (index: number) =>
    (points[index - 1]?.mean_ms ?? null) === null && (points[index + 1]?.mean_ms ?? null) === null;

  const sameDay = formatRecentDay(first.first_solved_at) === formatRecentDay(last.last_solved_at);
  const dates = spread(points.length, Math.min(7, Math.floor((width - LEFT) / 96)))
    .map((index) => {
      const at = points[index]!.first_solved_at;
      return { index, label: sameDay ? formatClock(at) : formatRecentDay(at) };
    })
    .filter(({ label }, index, all) => label !== all[index - 1]?.label);

  // The label of the personal best goes below it, or above without the room.
  const bestY = y(personalBest);
  const bestLabelY = bestY + 13 + 24 <= BOTTOM ? bestY + 13 : bestY - 13 - 24;
  const bestLabelX = Math.min(
    Math.max(x(personalBestIndex) - LABEL_WIDTH / 2, LEFT),
    width - LABEL_WIDTH,
  );

  function point(event: PointerEvent<SVGSVGElement>) {
    const { left } = event.currentTarget.getBoundingClientRect();
    const index = Math.floor((event.clientX - left - LEFT) / band);
    setActive(Math.min(points.length - 1, Math.max(0, index)));
  }

  const shown = active === null ? undefined : points[active];
  const valueName = grouped ? `Mean of ${perPoint} solves` : 'Solve time';

  return (
    <section aria-labelledby="solve-times" className={styles.card}>
      <h2 id="solve-times" className={styles.title}>
        Solve times over time
      </h2>
      <div className={styles.about}>
        <p>
          {days} · Your saved solves
          {grouped && <> · Each point is the mean of {perPoint} solves</>}
        </p>
        <ul aria-label="Legend" className={styles.legend}>
          <li>
            <Sample>
              <line x1="0" x2="20" y1="6" y2="6" className={styles.line} />
            </Sample>
            {valueName}
          </li>
          <li>
            <Sample>
              <line x1="0" x2="20" y1="6" y2="6" className={styles.mean} />
            </Sample>
            Mean of all solves
          </li>
          {allDnf && (
            <li>
              <Sample>
                <Cross x={10} y={6} />
              </Sample>
              {grouped ? 'Only DNFs' : 'DNF'}
            </li>
          )}
        </ul>
      </div>

      <div ref={ref} className={styles.plot}>
        <svg
          role="img"
          aria-label={
            `${grouped ? `Means of ${perPoint} solves` : 'Solve times'}, ${days}. ` +
            `Personal best ${formatDuration(personalBest, decimals)}, mean ${formatDuration(mean, decimals)}. ` +
            'Every value is in the table below.'
          }
          width={width}
          height={HEIGHT}
          onPointerDown={point}
          onPointerMove={point}
          onPointerLeave={() => setActive(null)}
          onPointerCancel={() => setActive(null)}
        >
          {ticks.map((tick) => (
            <g key={tick}>
              <line x1={LEFT} x2={width} y1={y(tick)} y2={y(tick)} className={styles.grid} />
              <text x={0} y={y(tick) + 4} className={styles.axis}>
                {formatTick(tick, ticks[1]! - low)}
              </text>
            </g>
          ))}
          {dates.map(({ index, label }) => (
            <text
              key={index}
              x={Math.min(x(index), width - 24)}
              y={BOTTOM + 32}
              textAnchor="middle"
              className={styles.axis}
            >
              {label}
            </text>
          ))}
          {active !== null && (
            <line x1={x(active)} x2={x(active)} y1={TOP} y2={BOTTOM} className={styles.crosshair} />
          )}
          <line x1={LEFT} x2={width} y1={y(mean)} y2={y(mean)} className={styles.mean} />
          <path d={line} className={styles.line} />
          {points.map(({ mean_ms }, index) =>
            mean_ms === null ? (
              <Cross key={index} x={x(index)} y={BOTTOM + 9} />
            ) : (
              (points.length <= 30 || index === active || isAlone(index)) && (
                <circle
                  key={index}
                  cx={x(index)}
                  cy={y(mean_ms)}
                  // Several DNFs leave single points between them, close together.
                  r={points.length <= 30 || index === active ? 4 : 2}
                  className={styles.point}
                />
              )
            ),
          )}
          {points.length <= 6 &&
            band >= 72 &&
            points.map(
              ({ mean_ms }, index) =>
                mean_ms !== null &&
                index !== personalBestIndex && (
                  <text
                    key={index}
                    x={x(index)}
                    y={y(mean_ms) - 12}
                    textAnchor="middle"
                    className={styles.value}
                  >
                    {formatDuration(mean_ms, decimals)}
                  </text>
                ),
            )}
          <circle cx={x(personalBestIndex)} cy={bestY} r={4.5} className={styles.best} />
          <rect
            x={bestLabelX}
            y={bestLabelY}
            width={LABEL_WIDTH}
            height={24}
            rx={12}
            className={styles.bestLabel}
          />
          <text
            x={bestLabelX + LABEL_WIDTH / 2}
            y={bestLabelY + 16}
            textAnchor="middle"
            className={styles.value}
          >
            {formatDuration(personalBest, decimals)} · PB
          </text>
        </svg>
        {shown && active !== null && (
          <div
            aria-hidden="true"
            className={styles.tooltip}
            style={
              x(active) > width / 2 ? { right: width - x(active) + 12 } : { left: x(active) + 12 }
            }
          >
            <strong>
              {shown.mean_ms === null ? 'DNF' : formatDuration(shown.mean_ms, decimals)}
            </strong>
            {shown.solve_count > 1 && (
              <span>
                Mean of {shown.solve_count} solves
                {shown.best_ms !== null && <> · Best {formatDuration(shown.best_ms, decimals)}</>}
                {shown.dnf_count > 0 && <> · {dnfs(shown.dnf_count)}</>}
              </span>
            )}
            <span>{periodOf(shown)}</span>
          </div>
        )}
      </div>

      <details className={styles.details}>
        <summary>Show as a table</summary>
        <div className={styles.scroll} tabIndex={0} role="group" aria-label="Solve times">
          <table aria-labelledby="solve-times">
            <thead>
              <tr>
                <th scope="col">Recorded at</th>
                <th scope="col">{grouped ? 'Mean' : 'Solve time'}</th>
                {grouped && (
                  <>
                    <th scope="col">Best</th>
                    <th scope="col">Solves</th>
                    <th scope="col">DNFs</th>
                  </>
                )}
              </tr>
            </thead>
            <tbody>
              {points.toReversed().map((item, index) => (
                <tr key={points.length - index}>
                  <td>{periodOf(item)}</td>
                  <td>{item.mean_ms === null ? 'DNF' : formatDuration(item.mean_ms, decimals)}</td>
                  {grouped && (
                    <>
                      <td>
                        {item.best_ms === null ? 'DNF' : formatDuration(item.best_ms, decimals)}
                      </td>
                      <td>{item.solve_count}</td>
                      <td>{item.dnf_count}</td>
                    </>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </section>
  );
}

function Sample({ children }: { children: React.ReactNode }) {
  return (
    <svg aria-hidden="true" width={20} height={12}>
      {children}
    </svg>
  );
}

function Cross({ x, y }: { x: number; y: number }) {
  return <path d={`M${x - 3} ${y - 3}l6 6m0 -6l-6 6`} className={styles.cross} />;
}
