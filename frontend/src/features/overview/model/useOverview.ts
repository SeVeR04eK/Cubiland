import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';

import {
  courseToContinue,
  learningStreakQuery,
  nextLesson,
  useCourseList,
} from '@/features/learning';
import { timerSettingsQuery } from '@/features/settings';
import {
  goalsQuery,
  latestSolvesQuery,
  sessionsQuery,
  solvesTodayQuery,
  timesQuery,
} from '@/features/solving';
import { stepInsteadOfLesson } from '@/features/welcome';
import { loadFailure } from '@/shared/lib/loadFailure';
import { USUAL_PUZZLE } from '@/shared/lib/puzzles';

import { useNewDay } from './useNewDay';

/** Where the signed-in user left off, over all courses and sessions. */
export function useOverview() {
  useNewDay();

  const courses = useCourseList();
  const entry = courseToContinue(courses.entries ?? []);
  const next = entry && nextLesson(entry.lessons, entry.progress);

  const streak = useQuery(learningStreakQuery());
  const today = useQuery(solvesTodayQuery());
  const latest = useQuery(latestSolvesQuery());
  const sessions = useQuery(sessionsQuery());
  const lastSession = latest.data?.items[0]?.session_id;
  // The cube that the user has solved last.
  const lastPuzzle = sessions.data?.find(({ id }) => id === lastSession)?.puzzle;
  const puzzle = lastPuzzle ?? USUAL_PUZZLE;
  const times = useQuery(timesQuery(puzzle));
  // The goals are about this one.
  const usualTimes = useQuery(timesQuery(USUAL_PUZZLE));
  const goals = useQuery(goalsQuery());
  // Only decides what comes first, so the page does without it if it cannot be loaded.
  const settings = useQuery(timerSettingsQuery());

  const shown = [streak, times, usualTimes, today, latest, goals];
  const queries = [...shown, sessions];
  const failure = loadFailure(queries);
  const isRetrying = courses.isRetrying || failure.isRetrying;
  const isLoading =
    (courses.isPending && !courses.isRetrying) ||
    [...queries, settings].some((query) => query.isPending && !query.isFetched);
  const hasData = courses.entries !== undefined || shown.some((query) => query.data !== undefined);

  // Once shown, the page stays while a part of it is loaded for the first time.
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
      isLoading: courses.isPending,
      entries: courses.entries,
      entry,
      next,
      /** For someone who can solve a cube and does not follow the lessons. */
      instead: hasNoLessons ? stepInsteadOfLesson(settings.data?.starting_point) : undefined,
    },
    /** What the last solves and the times are about. */
    puzzle,
    /** Each is undefined when it could not be loaded. */
    streak: streak.data,
    times: times.data,
    usualTimes: usualTimes.data,
    solvesToday: today.data,
    // Without their cube, they would stand beside the numbers of another one.
    latest: lastSession && !lastPuzzle ? undefined : latest.data?.items,
    goals: goals.data,
  };
}

export type Overview = ReturnType<typeof useOverview>;
