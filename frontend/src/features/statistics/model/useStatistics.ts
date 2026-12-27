import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';

import { useIsLocked } from '@/features/premium';
import { overviewQuery, timesQuery } from '@/features/solving';
import { loadFailure } from '@/shared/lib/loadFailure';

import { monthsQuery } from '../api/months';
import { stepsQuery } from '../api/steps';
import { trendsQuery } from '../api/trends';

/**
 * The statistics of one session, or with null of all. The ones before stay until
 * all of the next are there: numbers of two sessions would contradict each other.
 */
export function useStatistics(sessionId: string | null) {
  const overview = useQuery(overviewQuery(sessionId));
  const times = useQuery(timesQuery(sessionId));
  const trends = useQuery(trendsQuery(sessionId));
  const steps = useQuery(stepsQuery(sessionId));
  // The long-term trend belongs to Premium.
  const isLocked = useIsLocked();
  const loadedMonths = useQuery({ ...monthsQuery(sessionId), enabled: isLocked === false });
  const months = isLocked ? null : loadedMonths.data?.months;
  const queries = [overview, times, trends, steps, loadedMonths];

  const loaded =
    overview.data && times.data && trends.data && steps.data && months !== undefined
      ? {
          sessionId,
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
    (last?.sessionId !== loaded.sessionId ||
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
