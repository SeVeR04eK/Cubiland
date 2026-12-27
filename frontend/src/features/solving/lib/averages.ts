import { t } from '@lingui/core/macro';

import type { TimedSolve } from '../api/types';
import { type Decimals, formatTime, resultMs } from './formatTime';

/** The result of an attempt without a time. It is slower than every time. */
export const DNF = Infinity;

/** Whole milliseconds or DNF; null with too few solves; undefined while unknown. */
export type Average = number | null | undefined;

export type Metric = 'SINGLE' | 'MO3' | 'AO5' | 'AO12' | 'AO25' | 'AO50' | 'AO100';

interface MetricRule {
  metric: Metric;
  label: string;
  solves: number;
  /** How many of the fastest, and as many of the slowest, are left out. */
  trim: number;
}

/**
 * The same rules as in the API, see BUSINESS_RULES.md, section 6.1. An average
 * leaves out 5 % at each end, rounded up; Mo3 is a plain mean.
 */
export const METRICS: readonly MetricRule[] = [
  { metric: 'SINGLE', label: t`Single`, solves: 1, trim: 0 },
  { metric: 'MO3', label: 'Mo3', solves: 3, trim: 0 },
  { metric: 'AO5', label: 'Ao5', solves: 5, trim: 1 },
  { metric: 'AO12', label: 'Ao12', solves: 12, trim: 1 },
  { metric: 'AO25', label: 'Ao25', solves: 25, trim: 2 },
  { metric: 'AO50', label: 'Ao50', solves: 50, trim: 3 },
  { metric: 'AO100', label: 'Ao100', solves: 100, trim: 5 },
];

/** The time that counts, with the penalty. */
export function resultOf(solve: TimedSolve): number {
  return resultMs(solve) ?? DNF;
}

/** Newest first, in the order of the API. */
export function byNewest(a: TimedSolve, b: TimedSolve): number {
  return Date.parse(b.solved_at) - Date.parse(a.solved_at) || (a.id < b.id ? 1 : -1);
}

/** Whole milliseconds, half up. */
function mean(sum: number, count: number): number {
  return Math.floor(sum / count + 0.5);
}

/** The faster of two averages, one of which may have no value. */
export function fasterOf(a: number | null, b: number | null): number | null {
  if (a === null || b === null) return a ?? b;
  return Math.min(a, b);
}

/** Where a value is, or belongs, in a sorted list. */
function positionOf(sorted: number[], value: number): number {
  let low = 0;
  let high = sorted.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (sorted[middle]! < value) low = middle + 1;
    else high = middle;
  }
  return low;
}

export interface MetricValues {
  /** Of the newest solves. */
  current: number | null;
  /** The fastest of any solves in a row. */
  best: number | null;
}

/** One metric of results given newest first. */
export function calculateMetric(
  results: readonly number[],
  { solves, trim }: Pick<MetricRule, 'solves' | 'trim'>,
): MetricValues {
  const sorted: number[] = [];
  let current: number | null = null;
  let best: number | null = null;
  results.forEach((result, index) => {
    if (index >= solves) sorted.splice(positionOf(sorted, results[index - solves]!), 1);
    sorted.splice(positionOf(sorted, result), 0, result);
    if (sorted.length < solves) return;
    // With more DNFs than are left out, the sum is infinite, which is a DNF.
    const counted = sorted.slice(trim, solves - trim);
    const value = mean(
      counted.reduce((sum, time) => sum + time, 0),
      counted.length,
    );
    current ??= value;
    best = fasterOf(best, value);
  });
  return { current, best };
}

/** One row of the averages of a session. */
export interface SessionMetric {
  metric: Metric;
  label: string;
  current: Average;
  best: Average;
}

/** Every metric of results given newest first. */
export const calculateMetrics = (results: readonly number[]): (SessionMetric & MetricValues)[] =>
  METRICS.map(({ metric, label, ...rule }) => ({
    metric,
    label,
    ...calculateMetric(results, rule),
  }));

/** Calculated from every solve there is. */
export function calculateStatistics(solves: readonly TimedSolve[]): SessionMetric[] {
  return calculateMetrics(solves.toSorted(byNewest).map(resultOf));
}

/** Like "12.34", "DNF" or "–" for too few solves; nothing while it is unknown. */
export function formatAverage(value: Average, decimals: Decimals = 2): string {
  if (value === undefined) return '';
  if (value === null) return '–';
  return value === DNF ? 'DNF' : formatTime(value, decimals);
}
