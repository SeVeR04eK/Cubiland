import { t } from '@lingui/core/macro';
import { Trans } from '@lingui/react/macro';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Navigate } from 'react-router';

import { useTimeDecimals, useTimerSettings } from '@/features/settings';
import {
  type FinishedSolve,
  formatMeasured,
  formatResult,
  LeaveQuestion,
  NextHint,
  PenaltyButtons,
  TimerScreen,
  useScrambleTo,
} from '@/features/solving';
import { ApiError } from '@/services/api';
import { cx } from '@/shared/lib/cx';
import { loadFailure } from '@/shared/lib/loadFailure';
import { usePageTitle } from '@/shared/lib/usePageTitle';
import { Button, MatPage, StatusMessage, TextLink, toast } from '@/shared/ui';

import {
  COMPETITION_SOLVES,
  type OwnCompetition,
  ownCompetitionQuery,
  saveCompetitionSolve,
} from '../api/competitionApi';
import styles from './CompetitionTimer.module.css';

const RESULTS = '/community/competition';
/** The API takes nothing below it. Nobody has ever been that fast. */
const FASTEST_MS = 2_500;
const NOT_SAVED = t`This solve is not saved yet. Check your connection.`;

/** The timer with the cubes of the week in place of random ones. */
export function CompetitionTimer() {
  usePageTitle(t`Competition of the week`);
  // Loaded anew only when the page opens: a solve belongs to the cube it was begun with, also
  // when another tab has gone on meanwhile.
  const query = useQuery({
    ...ownCompetitionQuery(),
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
  const { hasFailed, isRetrying, retry } = loadFailure([query]);

  if (query.data && query.isFetchedAfterMount) {
    if (!query.data.next_cube) return <Navigate to={RESULTS} replace />;
    // A new week begins anew.
    return <Attempts key={query.data.week} own={query.data} />;
  }
  if (!hasFailed) {
    return (
      <main data-ground="mat" className={styles.loading}>
        <p role="status" className="visually-hidden">
          <Trans>Loading the competition</Trans>
        </p>
      </main>
    );
  }
  return (
    <main className={styles.loading}>
      <MatPage
        cube="stuck"
        title={t`The competition did not load`}
        text={t`The solves that you have saved are safe. Check your connection, then try again.`}
        actions={
          <Button loading={isRetrying} loadingLabel={t`Loading`} onClick={retry}>
            <Trans>Load it again</Trans>
          </Button>
        }
      />
    </main>
  );
}

interface SolveToSave {
  solve: FinishedSolve;
  /** Leaves the page, if the user still wants that. */
  leave?: () => boolean;
}

function Attempts({ own }: { own: OwnCompetition }) {
  const queryClient = useQueryClient();
  const scrambles = useScrambleTo(own.next_cube);
  const decimals = useTimeDecimals();
  const inspects = useTimerSettings().inspection !== 'OFF';
  const [last, setLast] = useState<{ solve: FinishedSolve; isSaved: boolean } | null>(null);
  const [isTooFast, setIsTooFast] = useState(false);
  const number = own.solves.length + 1;

  const saving = useMutation({
    // Tries offline too, to say at once that the solve is not saved.
    networkMode: 'always',
    mutationFn: ({ solve: { duration_ms, penalty } }: SolveToSave) =>
      saveCompetitionSolve({ week: own.week, number, duration_ms, penalty }),
    onSuccess: (next, { solve, leave }) => {
      // The next page loads the solves anew. Here the last one would lead to the results.
      if (leave?.()) return;
      setLast({ solve, isSaved: true });
      queryClient.setQueryData(ownCompetitionQuery().queryKey, next);
    },
    onError: (error) => {
      if (!(error instanceof ApiError && error.status === 409)) return;
      // Trying again would not help.
      setLast(null);
      toast.error(t`This solve does not count`, {
        description: t`The week is over, or you have already done this one somewhere else.`,
      });
      void queryClient.invalidateQueries({ queryKey: ['competition'] });
    },
  });

  const lastSolve = last && { ...last.solve, session_id: null };
  const unsaved = lastSolve && !last.isSaved ? lastSolve : null;

  function finish(solve: FinishedSolve) {
    saving.reset();
    setIsTooFast(solve.duration_ms < FASTEST_MS);
    setLast(solve.duration_ms < FASTEST_MS ? null : { solve, isSaved: false });
  }

  return (
    <>
      <TimerScreen
        title={t`Competition of the week`}
        scrambles={scrambles}
        lastSolve={lastSolve}
        paused={unsaved !== null}
        onSolve={finish}
        hint={
          isTooFast && (
            <StatusMessage tone="error" className={styles.tooFast}>
              <Trans>
                That was under 2.50 seconds and does not count. Scramble the cube again and repeat
                this solve.
              </Trans>
            </StatusMessage>
          )
        }
        result={
          unsaved ? (
            <>
              <p className={styles.remark}>
                {saving.isError
                  ? NOT_SAVED
                  : t`Solve ${number} of ${COMPETITION_SOLVES}. Once it is saved, it stays as it is.`}
              </p>
              <div className={styles.actions}>
                <Button
                  size="small"
                  loading={saving.isPending}
                  loadingLabel={t`Saving`}
                  onClick={() => saving.mutate({ solve: unsaved })}
                >
                  <Trans>Save {formatMeasured(unsaved, decimals)}</Trans>
                </Button>
                <PenaltyButtons
                  penalty={unsaved.penalty}
                  disabled={saving.isPending}
                  onChange={(penalty) =>
                    setLast({ solve: { ...unsaved, penalty }, isSaved: false })
                  }
                />
              </div>
            </>
          ) : (
            <>
              <p className={styles.remark}>
                <Trans>
                  Solve {own.solves.length} of {COMPETITION_SOLVES} is saved.
                </Trans>
              </p>
              <p className={styles.next}>
                <NextHint inspects={inspects} />
              </p>
            </>
          )
        }
        sheetLabel={t`Your solves`}
        sheet={<Sheet own={own} />}
      />
      {unsaved && (
        <LeaveQuestion
          solve={unsaved}
          isSaving={saving.isPending}
          failure={saving.isError ? NOT_SAVED : undefined}
          onSave={(leave) => saving.mutate({ solve: unsaved, leave })}
        />
      )}
    </>
  );
}

function Sheet({ own }: { own: OwnCompetition }) {
  const decimals = useTimeDecimals();
  return (
    <>
      <h2 className={styles.heading}>
        <Trans>Competition of the week</Trans>
      </h2>
      <ol className={styles.solves}>
        {Array.from({ length: COMPETITION_SOLVES }, (_, index) => {
          const solve = own.solves[index];
          return (
            <li
              key={index}
              aria-current={index === own.solves.length ? 'step' : undefined}
              className={cx(styles.solve, index === own.solves.length && styles.current)}
            >
              <span className={styles.number}>{index + 1}</span>
              <span className={cx(!solve && styles.none)}>
                {solve ? formatResult(solve, decimals) : '–'}
              </span>
            </li>
          );
        })}
      </ol>
      <p className={styles.rule}>
        <Trans>The best and the worst are left out. The other three make your average.</Trans>
      </p>
      <p className={styles.back}>
        <TextLink to={RESULTS}>
          <Trans>All results</Trans>
        </TextLink>
      </p>
    </>
  );
}
