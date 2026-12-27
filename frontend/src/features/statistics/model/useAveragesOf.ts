import { t } from '@lingui/core/macro';
import { keepPreviousData, useQueries, useQuery } from '@tanstack/react-query';

import {
  type Metric,
  METRICS,
  type Solve,
  type SolveSource,
  timesQuery,
  toAverage,
} from '@/features/solving';

import { bestSolvesQuery } from '../api/bestSolves';
import { type LeftOut, leftOutOf } from '../lib/leftOut';

export interface AverageOfSolve {
  metric: Metric;
  label: string;
  value: number | null;
  /** Such as "left out as the fastest"; missing if the solve counts, or while that is not known. */
  role: string | undefined;
}

/** The best averages that a solve is part of, among those of a session or a cube. */
export function useAveragesOf(
  solve: Pick<Solve, 'id' | 'session_id' | 'solved_at'>,
  source: SolveSource,
): AverageOfSolve[] {
  const times = useQuery({ ...timesQuery(source), placeholderData: keepPreviousData });
  const solvedAt = Date.parse(solve.solved_at);
  const averages = METRICS.flatMap((rule) => {
    const best = times.data?.metrics.find(({ metric }) => metric === rule.metric)?.best;
    const isIn =
      best?.session_id === solve.session_id &&
      Date.parse(best.first_solved_at) <= solvedAt &&
      solvedAt <= Date.parse(best.last_solved_at);
    return rule.solves > 1 && isIn ? [{ ...rule, value: toAverage(best) }] : [];
  });

  const solves = useQueries({
    // A mean has no solves that are left out.
    queries: averages.map(({ metric, trim }) => ({
      ...bestSolvesQuery(metric, source),
      enabled: trim > 0,
    })),
  });

  return averages.map(({ metric, label, trim, value }, index) => {
    const leftOut = leftOutOf(solves[index]?.data?.solves ?? []).get(solve.id);
    return {
      metric,
      label,
      value,
      role: leftOut && roleOf(leftOut, trim === 1),
    };
  });
}

function roleOf(leftOut: LeftOut, isAlone: boolean): string {
  if (leftOut === 'fastest') {
    return isAlone ? t`left out as the fastest` : t`left out as one of the fastest`;
  }
  return isAlone ? t`left out as the slowest` : t`left out as one of the slowest`;
}
