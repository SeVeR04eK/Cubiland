import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';

import { overviewQuery, timesQuery } from '@/features/solving';
import { loadFailure } from '@/shared/lib/loadFailure';

import { trendsQuery } from '../api/trends';

/**
 * The statistics of one session, or with null of all. The ones before stay until
 * all of the next are there: numbers of two sessions would contradict each other.
 */
export function useStatistics(sessionId: string | null) {
  const overview = useQuery(overviewQuery(sessionId));
  const times = useQuery(timesQuery(sessionId));
  const trends = useQuery(trendsQuery(sessionId));
  const queries = [overview, times, trends];

  const loaded = overview.data &&
    times.data &&
    trends.data && {
      sessionId,
      overview: overview.data,
      times: times.data,
      trends: trends.data,
    };
  const [last, setLast] = useState(loaded);
  if (
    loaded &&
    (last?.sessionId !== loaded.sessionId ||
      last.overview !== loaded.overview ||
      last.times !== loaded.times ||
      last.trends !== loaded.trends)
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
