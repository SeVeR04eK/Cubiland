import { plural, t } from '@lingui/core/macro';
import { Trans } from '@lingui/react/macro';
import { useQueryClient } from '@tanstack/react-query';
import { Navigate } from 'react-router';

import { useAuthStore } from '@/features/identity';
import { saveUnsavedSolves, useUnsavedSolves } from '@/features/solving';
import { useAsked } from '@/features/welcome';
import { usePageTitle } from '@/shared/lib/usePageTitle';
import { Button, ButtonLink, MatPage, useFailureMessage } from '@/shared/ui';

import { useOverview } from '../model/useOverview';
import { Exercises } from './Exercises';
import { Goals } from './Goals';
import { LastSolves, NoSolves } from './LastSolves';
import { NextStep } from './NextStep';
import { Numbers } from './Numbers';
import { OverviewLoading } from './OverviewLoading';
import styles from './OverviewPage.module.css';
import { TodaysScramble } from './TodaysScramble';

/**
 * Where the signed-in user left off, over all courses and sessions. A part that
 * cannot be loaded says so and leaves the others in place, because this is the
 * page everything else is reached from.
 */
export function OverviewPage() {
  usePageTitle(t`Overview`);
  const queryClient = useQueryClient();
  const userId = useAuthStore((state) => state.user?.id);
  const isSaving = useUnsavedSolves((state) => state.saving);
  const unsaved = useUnsavedSolves(
    (state) => state.solves.filter((solve) => solve.user_id === userId).length,
  );
  const overview = useOverview();
  const { isLoading, isEmpty, failure, learning, latest, times, goals, puzzle } = overview;

  useFailureMessage(
    {
      title: plural(unsaved, {
        one: '# solve is not saved yet',
        other: '# solves are not saved yet',
      }),
      retryLabel: t`Save again`,
    },
    unsaved > 0 && !isSaving,
    () => userId && void saveUnsavedSolves(queryClient, userId),
  );
  useFailureMessage(
    { title: t`Some of your activity could not be loaded` },
    failure.hasFailed && !failure.isRetrying && !isEmpty && !isLoading,
    failure.retry,
  );

  // Before the rest has loaded, because a new user goes on from here at once.
  if (overview.isUnasked && useAsked.getState().userId !== userId) {
    return <Navigate to="/welcome" replace />;
  }
  if (isLoading) return <OverviewLoading />;
  if (isEmpty) {
    return (
      <MatPage
        cube="stuck"
        title={t`Your overview did not load`}
        text={t`Your solves and your lessons are safe. Check your connection, then load them again.`}
        actions={
          <>
            <Button loading={failure.isRetrying} loadingLabel={t`Loading`} onClick={failure.retry}>
              <Trans>Load again</Trans>
            </Button>
            <ButtonLink to="/timer" kind="secondary">
              <Trans>Open the timer</Trans>
            </ButtonLink>
          </>
        }
      />
    );
  }

  const isWithoutSolves = latest?.length === 0;
  return (
    <main className={styles.page}>
      <NextStep {...learning} />
      <div data-ground="sheet" className={styles.sheet}>
        <div className={styles.columns}>
          {isWithoutSolves ? (
            <NoSolves />
          ) : (
            <div className={styles.column}>
              <LastSolves solves={latest} puzzle={puzzle} />
              <TodaysScramble />
            </div>
          )}
          <div className={styles.column}>
            <Numbers
              isFirstDay={isWithoutSolves}
              puzzle={puzzle}
              times={times}
              solvesToday={overview.solvesToday}
              streak={overview.streak}
            />
            {goals && !(isWithoutSolves && goals.length === 0) && (
              <Goals goals={goals} times={overview.usualTimes} solvesToday={overview.solvesToday} />
            )}
          </div>
        </div>
        <Exercises entries={learning.entries ?? []} />
      </div>
    </main>
  );
}
