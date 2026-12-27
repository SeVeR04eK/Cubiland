import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';

import { useIsLocked } from '@/features/premium';
import { overviewQuery, type SolveSource, timesQuery } from '@/features/solving';
import { loadFailure } from '@/shared/lib/loadFailure';

import { monthsQuery } from '../api/months';
import { stepsQuery } from '../api/steps';
import { trendsQuery } from '../api/trends';

/**
 * The statistics of a session or a cube. The ones before stay until
 * all of the next are there: numbers of two sessions would contradict each other.
 */
export function useStatistics(source: SolveSource) {
  const overview = useQuery(overviewQuery(source));
  const times = useQuery(timesQuery(source));
  const trends = useQuery(trendsQuery(source));
  const steps = useQuery(stepsQuery(source));
  // The long-term trend belongs to Premium.
  const isLocked = useIsLocked();
  const loadedMonths = useQuery({ ...monthsQuery(source), enabled: isLocked === false });
  const months = isLocked ? null : loadedMonths.data?.months;
  const queries = [overview, times, trends, steps, loadedMonths];

  const loaded =
    overview.data && times.data && trends.data && steps.data && months !== undefined
      ? {
          source,
          overview: overview.data,
          times: times.data,
          trends: trends.data,
          steps: steps.data,
          /** null for someone who would need Premium for them. */
          months,
        }
      : undefined;
  const [last, setLast] = useState(loaded);
  if (
    loaded &&
    (last?.source !== loaded.source ||
      last.overview !== loaded.overview ||
      last.times !== loaded.times ||
      last.trends !== loaded.trends ||
      last.steps !== loaded.steps ||
      last.months !== loaded.months)
  ) {
    setLast(loaded);
  }

  return {
    /** Missing until the first ones are there. */
    statistics: loaded ?? last,
    /** They are about the session before. */
    isOutdated: !loaded,
    failure: loadFailure(queries),
    isError: queries.some((query) => query.isError),
  };
}
