import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';

import {
  courseToContinue,
  learningStreakQuery,
  lessonQuery,
  nextLesson,
  useCourseList,
} from '@/features/learning';
import { latestSolvesQuery, solvesTodayQuery, timesQuery } from '@/features/solving';
import { loadFailure } from '@/shared/lib/loadFailure';

import { useNewDay } from './useNewDay';

/** Where the signed-in user left off, over all courses and sessions. */
export function useOverview() {
  useNewDay();

  const courses = useCourseList();
  const entry = courseToContinue(courses.entries ?? []);
  const next = entry && nextLesson(entry.lessons, entry.progress);
  const lesson = useQuery({ ...lessonQuery(next?.id ?? ''), enabled: next !== undefined });

  const streak = useQuery(learningStreakQuery());
  const times = useQuery(timesQuery(null));
  const today = useQuery(solvesTodayQuery());
  const latest = useQuery(latestSolvesQuery());

  // A query that is not enabled stays pending.
  const queries = [streak, times, today, latest, ...(next ? [lesson] : [])];
  const failure = loadFailure(queries);
  const isRetrying = courses.isRetrying || failure.isRetrying;
  const isLoading =
    (courses.isPending && !courses.isRetrying) ||
    queries.some((query) => query.isPending && !query.isFetched);
  const hasData =
    courses.entries !== undefined || queries.some((query) => query.data !== undefined);

  // Once shown, the page stays while a part of it is loaded for the first time,
  // such as the lessons after a retry of the courses.
  const [isShown, setIsShown] = useState(false);
  if (!isShown && !isLoading && hasData) setIsShown(true);

  return {
    isLoading: isLoading && !isShown,
    /** Whether there is nothing to show at all. */
    isEmpty: !hasData,
    failure: {
      hasFailed: courses.hasFailed || failure.hasFailed,
      isRetrying,
      retry: () => {
        courses.retry();
        failure.retry();
      },
    },
    learning: {
      /** Also while they are loaded again. */
      isLoading: courses.isPending || (next !== undefined && lesson.isPending),
      entries: courses.entries,
      entry,
      next,
      objective: lesson.data?.content.objective,
    },
    /** Each is undefined when it could not be loaded. */
    streak: streak.data,
    times: times.data,
    solvesToday: today.data,
    latest: latest.data?.items,
  };
}

export type Overview = ReturnType<typeof useOverview>;
