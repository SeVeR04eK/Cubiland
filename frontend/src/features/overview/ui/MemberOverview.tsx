import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router';

import { useAuthStore } from '@/features/identity';
import {
  courseToContinue,
  hasStarted,
  learningStreakQuery,
  useCourseList,
} from '@/features/learning';
import { useTimeDecimals } from '@/features/settings';
import {
  DNF,
  latestSolvesQuery,
  overviewQuery,
  saveUnsavedSolves,
  solvesTodayQuery,
  toAverage,
  UnsavedNote,
  useUnsavedSolves,
} from '@/features/solving';
import { bestSolvesQuery, formatDuration } from '@/features/statistics';
import { formatRecentDateTime } from '@/shared/lib/formatDate';
import {
  Button,
  ButtonLink,
  EmptyState,
  ErrorState,
  LoadingState,
  StatusMessage,
  WorkspacePage,
} from '@/shared/ui';

import { streakCaption } from '../lib/learning';
import { useNewDay } from '../model/useNewDay';
import { LearningCard } from './LearningCard';
import styles from './Overview.module.css';
import { PractiseCard } from './PractiseCard';
import { RecentSolves } from './RecentSolves';
import { StatCards } from './StatCards';

const NOT_LOADED = { caption: 'Could not be loaded' };

/**
 * Where the signed-in user left off, over all courses and sessions. A part that
 * cannot be loaded says so and leaves the others in place, because this is the
 * page everything else is reached from.
 */
export function MemberOverview() {
  const queryClient = useQueryClient();
  const decimals = useTimeDecimals();
  const userId = useAuthStore((state) => state.user?.id);
  const saving = useUnsavedSolves((state) => state.saving);
  const allUnsaved = useUnsavedSolves((state) => state.solves);
  const unsaved = allUnsaved.filter((solve) => solve.user_id === userId).length;

  useNewDay();

  const courses = useCourseList();
  const streak = useQuery(learningStreakQuery());
  const overview = useQuery(overviewQuery(null));
  const bestAo5 = useQuery(bestSolvesQuery('AO5'));
  const today = useQuery(solvesTodayQuery());
  const latest = useQuery(latestSolvesQuery());
  const queries = [streak, overview, bestAo5, today, latest];

  // A part that is loaded again after it failed does not hide the page.
  const isRetrying =
    courses.isRetrying || queries.some((query) => query.isPending && query.isFetched);
  // The lessons and the progress are asked for only once the courses are here.
  const coursesLoading = courses.isPending && !courses.isRetrying;
  const isLoading = coursesLoading || queries.some((query) => query.isPending && !query.isFetched);
  const hasData =
    courses.entries !== undefined || queries.some((query) => query.data !== undefined);
  const isIncomplete = courses.isIncomplete || queries.some((query) => query.isError);
  const retry = () => {
    courses.retry();
    for (const query of queries) if (query.isError) void query.refetch();
  };

  // Once shown, the page stays while a part of it is loaded for the first time,
  // such as the lessons after a retry of the courses.
  const [isShown, setIsShown] = useState(false);
  if (!isShown && !isLoading && hasData) setIsShown(true);

  if ((isLoading && !isShown) || (!hasData && (isLoading || isRetrying))) {
    return (
      <main className={styles.state}>
        <LoadingState headingLevel={1} title="Overview" description="Loading your activity…" />
      </main>
    );
  }
  if (!hasData) {
    return (
      <main className={styles.state}>
        <ErrorState
          headingLevel={1}
          title="Overview"
          message="Your activity could not be loaded."
          onRetry={retry}
        />
      </main>
    );
  }

  const unsavedNote = unsaved > 0 && !saving && (
    <UnsavedNote
      count={unsaved}
      onRetry={() => userId && void saveUnsavedSolves(queryClient, userId)}
    />
  );

  const isNew =
    !isIncomplete &&
    !isRetrying &&
    !isLoading &&
    overview.data?.solve_count === 0 &&
    !courses.entries?.some(({ progress }) => progress && hasStarted(progress));
  if (isNew) {
    return (
      <main className={styles.state}>
        <EmptyState
          headingLevel={1}
          title="Overview"
          description="No learning progress or solves yet. Start a course or open the timer."
          action={
            <>
              <ButtonLink to="/courses">Browse courses</ButtonLink>
              <ButtonLink to="/timer" kind="secondary">
                Open timer
              </ButtonLink>
            </>
          }
        />
        {unsavedNote}
      </main>
    );
  }

  const entry = courseToContinue(courses.entries ?? []);
  const personalBest = overview.data?.personal_best;
  const average = toAverage(bestAo5.data?.result);
  // An average is finished by its last solve.
  const averagedAt = bestAo5.data?.solves.at(-1)?.solved_at;

  return (
    <WorkspacePage title="Overview" subtitle="Continue where you left off.">
      {unsavedNote}
      {(isIncomplete || isRetrying) && (
        <div className={styles.notice}>
          <StatusMessage tone="error">Some of your activity could not be loaded.</StatusMessage>
          <Button kind="secondary" loading={isRetrying} onClick={retry}>
            Retry
          </Button>
        </div>
      )}
      <div className={styles.cards}>
        <LearningCard
          entry={entry}
          loading={coursesLoading}
          failed={courses.entries === undefined}
        />
        <PractiseCard>Time a 3×3×3 solve and save your result.</PractiseCard>
      </div>
      <StatCards
        bestSingle={
          !overview.data
            ? NOT_LOADED
            : personalBest
              ? {
                  value: formatDuration(personalBest.time_ms, decimals),
                  caption: (
                    <Link to={`/timer/history/${personalBest.solve_id}?session=all`}>
                      {formatRecentDateTime(personalBest.solved_at)}
                    </Link>
                  ),
                }
              : { caption: overview.data.solve_count > 0 ? 'Only DNFs so far' : 'No solves yet' }
        }
        bestAo5={
          !bestAo5.data
            ? NOT_LOADED
            : average !== null && averagedAt
              ? {
                  value: average === DNF ? 'DNF' : formatDuration(average, decimals),
                  // The Performance page has nothing to show for DNFs alone.
                  caption:
                    overview.data && !personalBest ? (
                      formatRecentDateTime(averagedAt)
                    ) : (
                      <Link to="/statistics/ao5">{formatRecentDateTime(averagedAt)}</Link>
                    ),
                }
              : { caption: 'Needs 5 solves in one session' }
        }
        solvesToday={
          today.data === undefined
            ? NOT_LOADED
            : {
                value: today.data.toLocaleString('en-GB'),
                caption: today.data > 0 ? 'Keep the session going' : 'No solves yet today',
              }
        }
        learningStreak={
          !streak.data
            ? NOT_LOADED
            : {
                value: `${streak.data.day_count} ${streak.data.day_count === 1 ? 'day' : 'days'}`,
                caption: streakCaption(streak.data, entry?.progress),
              }
        }
      />
      <RecentSolves solves={latest.data?.items} personalBestId={personalBest?.solve_id} />
    </WorkspacePage>
  );
}
