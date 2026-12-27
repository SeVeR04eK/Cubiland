import { plural, t } from '@lingui/core/macro';
import { useQueryClient } from '@tanstack/react-query';
import { Outlet, useMatch } from 'react-router';

import { useAuthStore } from '@/features/identity';
import { saveUnsavedSolves, useUnsavedSolves } from '@/features/solving';
import { usePhoneLayout } from '@/shared/lib/usePhoneLayout';
import { Tabs, useFailureMessage } from '@/shared/ui';

import { useSessionFilter } from '../model/useSessionFilter';
import { SessionFilters } from './SessionFilters';
import styles from './StatisticsLayout.module.css';

/** What the pages of the statistics share: their tabs and the choice of a session. */
export function StatisticsLayout() {
  const isPhone = usePhoneLayout();
  const isSolveOpen = useMatch('/statistics/history/:solveId') !== null;
  const { sessions, puzzles, source, search, select } = useSessionFilter();
  useUnsavedMessage();

  return (
    <>
      {/* A phone shows an open solve on a page of its own. */}
      {!(isPhone && isSolveOpen) && (
        <section aria-label={t`What is shown`} data-ground="mat" className={styles.head}>
          <Tabs
            label={t`Statistics`}
            tabs={[
              { to: `/statistics${search}`, label: t`Performance`, end: true },
              { to: `/statistics/history${search}`, label: t`History` },
            ]}
          />
          {sessions && (
            <SessionFilters
              sessions={sessions}
              puzzles={puzzles}
              chosen={source}
              onSelect={select}
            />
          )}
        </section>
      )}
      <Outlet />
    </>
  );
}

/** Says that solves are missing here, because they still wait in this browser. */
function useUnsavedMessage() {
  const queryClient = useQueryClient();
  const userId = useAuthStore((state) => state.user?.id);
  const saving = useUnsavedSolves((state) => state.saving);
  const count = useUnsavedSolves(
    ({ solves }) => solves.filter((solve) => solve.user_id === userId).length,
  );
  useFailureMessage(
    {
      title: plural(count, {
        one: '# solve is not saved yet',
        other: '# solves are not saved yet',
      }),
      description: t`They are missing here until then.`,
      retryLabel: t`Save again`,
    },
    count > 0 && !saving,
    () => userId && void saveUnsavedSolves(queryClient, userId),
  );
}
