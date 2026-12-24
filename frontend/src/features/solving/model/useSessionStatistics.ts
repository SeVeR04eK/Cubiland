import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';

import { overviewQuery, RECENT_SOLVES, timesQuery } from '../api/queries';
import type { Page, Solve, StatisticsResult, TimedSolve } from '../api/types';
import {
  addUp,
  type Average,
  byNewest,
  calculateMean,
  calculateMetric,
  DNF,
  fasterOf,
  type Metric,
  METRICS,
  resultOf,
} from '../lib/averages';

export interface SessionStatistics {
  metrics: { metric: Metric; label: string; current: Average; best: Average }[];
  /** Of all solves with a time. */
  mean: Average;
  /** How many solves the mean leaves out; unknown while it loads. */
  dnfs: number | undefined;
}

const calculateMetrics = (results: readonly number[]) =>
  METRICS.map(({ metric, label, ...rule }) => ({
    metric,
    label,
    ...calculateMetric(results, rule),
  }));

/** Calculated from every solve there is. */
export function calculateStatistics(solves: readonly TimedSolve[]): SessionStatistics {
  const results = solves.toSorted(byNewest).map(resultOf);
  const total = addUp(results);
  return {
    metrics: calculateMetrics(results),
    mean: calculateMean(total),
    dnfs: results.length - total.timed,
  };
}

/** The fastest solve; of equally fast ones the first. Only DNFs have none. */
export function fastestOf(solves: readonly TimedSolve[]): TimedSolve | undefined {
  return solves
    .filter((solve) => resultOf(solve) !== DNF)
    .toSorted((a, b) => resultOf(a) - resultOf(b) || byNewest(b, a))[0];
}

/** What the API gives for an average. */
export function toAverage(result: StatisticsResult | null | undefined): number | null {
  return result ? (result.time_ms ?? DNF) : null;
}

interface MemberSolves {
  sessionId: string | null;
  /** The newest saved solves of the session. */
  recent: Page<Solve> | undefined;
  /** Solves of the session that wait in this browser. */
  unsavedHere: readonly TimedSolve[];
  /** Those of every session. */
  unsaved: readonly TimedSolve[];
}

/**
 * The averages of a signed-in user's session with the solves that are not saved
 * yet, so that they always match the solves on the screen. As long as every
 * solve of the session is loaded they are calculated here. In a longer session
 * the API adds the best averages and the mean of the solves that are not.
 */
export function useSessionStatistics({ sessionId, recent, unsavedHere, unsaved }: MemberSolves) {
  // Loaded in time for the first solve that no longer fits.
  const long = recent !== undefined && recent.pagination.total >= RECENT_SOLVES;
  const times = useQuery({ ...timesQuery(sessionId), enabled: long });
  const overview = useQuery({ ...overviewQuery(sessionId), enabled: long });
  const all = useQuery(overviewQuery(null));

  const statistics = useMemo((): SessionStatistics | undefined => {
    if (!recent) return undefined;
    // A solve whose save went through without an answer is in both lists. The
    // one that waits here has the latest penalty.
    const waiting = new Map(unsavedHere.map((solve) => [solve.id, solve]));
    const items = recent.items.filter(({ id }) => !waiting.has(id));
    if (recent.items.length >= recent.pagination.total) {
      return calculateStatistics([...items, ...unsavedHere]);
    }

    // Which solves surround one that is older than these is not known.
    const oldest = recent.items.at(-1);
    const newer = unsavedHere.filter((solve) => oldest && byNewest(solve, oldest) <= 0);
    const loaded = calculateMetrics([...items, ...newer].sort(byNewest).map(resultOf));

    const replaced = recent.items.filter(({ id }) => waiting.has(id));
    const saved = new Set(replaced.map(({ id }) => id));
    // One that is older than the loaded solves may be stored as well. Whether the
    // API counts it, and with which penalty, is not known until it is saved.
    const isUnclear = unsavedHere.some((solve) => !saved.has(solve.id) && !newer.includes(solve));
    // The saved best can be one with the old penalty, or of solves that are no
    // longer in a row. Then it is not known until all are saved.
    const isChanged = replaced.some((old) => resultOf(old) !== resultOf(waiting.get(old.id)!));
    const isBetween = unsavedHere.some(
      (solve) => !saved.has(solve.id) && byNewest(solve, recent.items[0]!) > 0,
    );
    const fastestUnsaved = Math.min(DNF, ...unsavedHere.map(resultOf));

    const added = addUp(unsavedHere.map(resultOf));
    const removed = addUp(replaced.map(resultOf));
    let mean: Average;
    let dnfs: number | undefined;
    if (overview.data && !isUnclear) {
      const { solve_count, dnf_count, total_ms } = overview.data;
      const timed = solve_count - dnf_count + added.timed - removed.timed;
      mean = calculateMean({ sum: total_ms + added.sum - removed.sum, timed });
      dnfs = solve_count + unsavedHere.length - replaced.length - timed;
    }
    return {
      metrics: loaded.map(({ metric, label, current, best }) => {
        const isSingle = metric === 'SINGLE';
        const apiBest = times.data?.metrics.find((item) => item.metric === metric)?.best;
        const isKnown = times.data && !isChanged && !isUnclear && (isSingle || !isBetween);
        return {
          metric,
          label,
          current: current ?? undefined,
          best: isKnown
            ? fasterOf(toAverage(apiBest), isSingle ? fasterOf(best, fastestUnsaved) : best)
            : undefined,
        };
      }),
      mean,
      dnfs,
    };
  }, [recent, unsavedHere, times.data, overview.data]);

  let personalBestId: string | undefined;
  if (all.data) {
    const saved = (recent?.items ?? []).filter((item) => !unsaved.some(({ id }) => id === item.id));
    const here = fastestOf([...saved, ...unsaved]);
    const best = all.data.personal_best;
    const latest = best && unsaved.find(({ id }) => id === best.solve_id);
    if (!best || !latest || resultOf(latest) === best.time_ms) {
      // Equally fast solves later on do not take the place of the first.
      const isBeaten =
        here &&
        (!best ||
          resultOf(here) < best.time_ms ||
          (resultOf(here) === best.time_ms &&
            Date.parse(here.solved_at) < Date.parse(best.solved_at)));
      personalBestId = isBeaten ? here.id : best?.solve_id;
    }
  }

  const failed = long && [times, overview].some((query) => query.isError && !query.data);
  const retry = () => {
    if (times.isError) void times.refetch();
    if (overview.isError) void overview.refetch();
  };
  return { statistics, personalBestId, failed, retry };
}
