import { joinNames } from '@/shared/i18n';
import { countOf } from '@/shared/lib/countOf';

import { DNF, resultOf, type Solve } from '@/features/solving';

/** The solves of one day, newest first. */
export interface Day {
  /** Any of its solves, for its date. */
  at: string;
  solves: Solve[];
  /** There may be more of them that are not loaded. */
  isPartial: boolean;
}

/** Fewer solves than this of a day that is not complete are left out. */
const ENOUGH = 50;

interface ListedPart {
  /** Whether there are solves to load before and after these. */
  hasNewer?: boolean;
  hasOlder: boolean;
  /** Shows all of them, because one in their middle is what the user came for. */
  isWhole?: boolean;
}

/**
 * Splits solves, newest first, into the days of the user's time zone. With more
 * to load, the last day may lack some of its solves. It then waits for them,
 * unless there is nothing else to show or it already has many.
 */
export function groupByDay(
  solves: readonly Solve[],
  { hasNewer = false, hasOlder, isWhole = false }: ListedPart,
): Day[] {
  const groups = new Map<string, Solve[]>();
  for (const solve of solves) {
    const day = new Date(solve.solved_at).toDateString();
    const others = groups.get(day);
    if (others) others.push(solve);
    else groups.set(day, [solve]);
  }
  const days = [...groups.values()].map((ofDay, index) => ({
    at: ofDay[0]!.solved_at,
    solves: ofDay,
    isPartial: (hasNewer && index === 0) || (hasOlder && index === groups.size - 1),
  }));
  const last = days.at(-1);
  if (!last || !hasOlder || isWhole) return days;
  return days.length > 1 && last.solves.length < ENOUGH ? days.slice(0, -1) : days;
}

/** The mean of the solves that have a time, in whole milliseconds; null without any. */
export function meanOf(solves: readonly Solve[]): number | null {
  const times = solves.map(resultOf).filter((time) => time !== DNF);
  if (times.length === 0) return null;
  return Math.floor(times.reduce((sum, time) => sum + time, 0) / times.length + 0.5);
}

/** The sessions of a day in words: "Evenings", "Evenings and School breaks" or "3 sessions". */
export function sessionsOf(
  solves: readonly Solve[],
  names: ReadonlyMap<string, string>,
): string | undefined {
  const ids = [...new Set(solves.map(({ session_id }) => session_id))];
  if (ids.length > 2) return countOf(ids.length, 'session');
  const known = ids.flatMap((id) => names.get(id) ?? []);
  return known.length === ids.length ? joinNames(known) : undefined;
}
