import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';

import {
  courseToContinue,
  learningStreakQuery,
  lessonQuery,
  nextLesson,
  useCourseList,
} from '@/features/learning';
import { timerSettingsQuery } from '@/features/settings';
import { goalsQuery, latestSolvesQuery, solvesTodayQuery, timesQuery } from '@/features/solving';
import { stepInsteadOfLesson } from '@/features/welcome';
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
  const goals = useQuery(goalsQuery());
  // Only decides what comes first, so the page does without it if it cannot be loaded.
  const settings = useQuery(timerSettingsQuery());

  // A query that is not enabled stays pending.
  const queries = [streak, times, today, latest, goals, ...(next ? [lesson] : [])];
  const failure = loadFailure(queries);
  const isRetrying = courses.isRetrying || failure.isRetrying;
  const isLoading =
    (courses.isPending && !courses.isRetrying) ||
    [...queries, settings].some((query) => query.isPending && !query.isFetched);
  const hasData =
    courses.entries !== undefined || queries.some((query) => query.data !== undefined);

  // Once shown, the page stays while a part of it is loaded for the first time,
  // such as the lessons after a retry of the courses.
  const [isShown, setIsShown] = useState(false);
  if (!isShown && !isLoading && hasData) setIsShown(true);

  const hasNoLessons =
    courses.entries?.every(({ progress }) =>
      progress?.lessons.every(({ status }) => status === 'NOT_STARTED'),
    ) ?? false;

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
    /** Whether this user has done nothing yet and was not asked how fast they are. */
    isUnasked:
      settings.data?.starting_point === null && hasNoLessons && latest.data?.items.length === 0,
    learning: {
      /** Also while they are loaded again. */
      isLoading: courses.isPending || (next !== undefined && lesson.isPending),
      entries: courses.entries,
      entry,
      next,
      objective: lesson.data?.content.objective,
      /** For someone who can solve a cube and does not follow the lessons. */
      instead: hasNoLessons ? stepInsteadOfLesson(settings.data?.starting_point) : undefined,
    },
    /** Each is undefined when it could not be loaded. */
    streak: streak.data,
    times: times.data,
    solvesToday: today.data,
    latest: latest.data?.items,
    goals: goals.data,
  };
}

export type Overview = ReturnType<typeof useOverview>;
