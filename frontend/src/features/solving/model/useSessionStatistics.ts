import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';

import { overviewQuery, RECENT_SOLVES, timesQuery } from '../api/queries';
import type { Page, Solve, StatisticsResult, TimedSolve } from '../api/types';
import {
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
  const { mean, timed } = calculateMean(results);
  return {
    metrics: calculateMetrics(results),
    mean,
    dnfs: results.length - timed,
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
    const { pagination } = recent;
    // A solve whose save went through without an answer is in both lists.
    const items = recent.items.filter((solve) => !unsavedHere.some(({ id }) => id === solve.id));
    if (recent.items.length >= pagination.total) {
      return calculateStatistics([...items, ...unsavedHere]);
    }

    // Which solves surround one that is older than these is not known.
    const oldest = recent.items.at(-1);
    const newer = unsavedHere.filter((solve) => oldest && byNewest(solve, oldest) <= 0);
    const loaded = calculateMetrics([...items, ...newer].sort(byNewest).map(resultOf));
    const saved = overview.data;
    const unlisted = unsavedHere.filter((solve) => !recent.items.some(({ id }) => id === solve.id));
    const added = calculateMean(unlisted.map(resultOf));
    const timed = saved ? saved.solve_count - saved.dnf_count : 0;
    return {
      metrics: loaded.map(({ metric, label, current, best }) => {
        const apiBest = times.data?.metrics.find((item) => item.metric === metric)?.best;
        return {
          metric,
          label,
          current: current ?? undefined,
          best: times.data && fasterOf(toAverage(apiBest), best),
        };
      }),
      mean:
        saved &&
        (timed + added.timed > 0
          ? Math.floor(
              ((saved.mean_ms ?? 0) * timed + (added.mean ?? 0) * added.timed) /
                (timed + added.timed) +
                0.5,
            )
          : null),
      dnfs: saved && saved.dnf_count + unlisted.length - added.timed,
    };
  }, [recent, unsavedHere, times.data, overview.data]);

  let personalBestId: string | undefined;
  if (all.data) {
    const here = fastestOf([...(recent?.items ?? []), ...unsaved]);
    const best = all.data.personal_best;
    // Equally fast solves later on do not take the place of the first.
    const beaten =
      here &&
      (!best ||
        resultOf(here) < best.time_ms ||
        (resultOf(here) === best.time_ms &&
          Date.parse(here.solved_at) < Date.parse(best.solved_at)));
    personalBestId = beaten ? here.id : best?.solve_id;
  }

  const failed = long && [times, overview].some((query) => query.isError && !query.data);
  const retry = () => {
    if (times.isError) void times.refetch();
    if (overview.isError) void overview.refetch();
  };
  return { statistics, personalBestId, failed, retry };
}
