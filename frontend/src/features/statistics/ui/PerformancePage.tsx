import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useParams } from 'react-router';

import { useAuthStore } from '@/features/identity';
import { useTimeDecimals } from '@/features/settings';
import {
  DNF,
  METRICS,
  overviewQuery,
  saveUnsavedSolves,
  timesQuery,
  toAverage,
  UnsavedNote,
  useUnsavedSolves,
} from '@/features/solving';
import { formatRecentDateTime } from '@/shared/lib/formatDate';
import { FROM_PAGE, useDialogRoute } from '@/shared/lib/useDialogRoute';
import {
  Button,
  ButtonLink,
  EmptyState,
  ErrorState,
  LoadingState,
  StatusMessage,
  WorkspacePage,
} from '@/shared/ui';

import { trendsQuery } from '../api/trends';
import { formatDuration } from '../lib/chart';
import { BestAverageDialog } from './BestAverageDialog';
import styles from './PerformancePage.module.css';
import { SolveTimesChart } from './SolveTimesChart';

const count = (value: number, name: string) =>
  `${value.toLocaleString('en-GB')} ${value === 1 ? name : `${name}s`}`;

/**
 * The user's saved solves of all sessions in numbers and over time. The solves
 * of a best average open over it and have their own address, such as
 * /statistics/ao5.
 */
export function PerformancePage() {
  const { average: opened } = useParams();
  const closeAverage = useDialogRoute('/statistics');
  const queryClient = useQueryClient();
  const decimals = useTimeDecimals();
  const userId = useAuthStore((state) => state.user?.id);
  const saving = useUnsavedSolves((state) => state.saving);
  const allUnsaved = useUnsavedSolves((state) => state.solves);
  const unsaved = allUnsaved.filter((solve) => solve.user_id === userId).length;

  const overview = useQuery(overviewQuery(null));
  const times = useQuery(timesQuery(null));
  const trends = useQuery(trendsQuery());
  const queries = [overview, times, trends];
  const retry = () => {
    for (const query of queries) if (query.isError) void query.refetch();
  };

  if (queries.some((query) => query.isError && !query.data)) {
    return (
      <main className={styles.state}>
        <ErrorState
          headingLevel={1}
          title="Performance"
          message="Your performance could not be loaded. Try again."
          onRetry={retry}
        />
      </main>
    );
  }
  if (!overview.data || !times.data || !trends.data) {
    return (
      <main className={styles.state}>
        <LoadingState
          headingLevel={1}
          title="Performance"
          description="Loading your performance…"
        />
      </main>
    );
  }

  const { solve_count, dnf_count, personal_best, mean_ms } = overview.data;
  const { points } = trends.data;
  const hasTimes = points.some((point) => point.mean_ms !== null);
  const unsavedNote = unsaved > 0 && !saving && (
    <UnsavedNote
      count={unsaved}
      onRetry={() => userId && void saveUnsavedSolves(queryClient, userId)}
    />
  );

  // The numbers from before stay when loading them again fails.
  const outdatedNote = queries.some((query) => query.isError) && (
    <div className={styles.outdated}>
      <StatusMessage tone="error">Your performance could not be updated.</StatusMessage>
      <Button kind="secondary" onClick={retry}>
        Retry
      </Button>
    </div>
  );

  // A DNF has no time to show.
  if (!personal_best || mean_ms === null || !hasTimes) {
    return (
      <main className={styles.state}>
        <EmptyState
          headingLevel={1}
          title="Performance"
          description="No eligible solves yet. Record a solve to review your performance."
          action={<ButtonLink to="/timer">Open timer</ButtonLink>}
        />
        {outdatedNote}
        {unsavedNote}
      </main>
    );
  }

  const averages = METRICS.flatMap(({ metric, label, solves }) => {
    const best = toAverage(times.data.metrics.find((item) => item.metric === metric)?.best);
    return solves === 1 || best === null ? [] : [{ metric, label, best }];
  });
  const shown = METRICS.find(
    ({ metric, solves }) => solves > 1 && metric.toLowerCase() === opened?.toLowerCase(),
  );
  const timed = solve_count - dnf_count;
  const covered = times.data.solve_count;

  return (
    <WorkspacePage title="Performance" subtitle="Review your recorded solve durations.">
      {unsavedNote}
      {outdatedNote}
      <div className={styles.numbers}>
        <section aria-labelledby="personal-best" className={styles.card}>
          <h2 id="personal-best">Personal best</h2>
          <p className={styles.number}>{formatDuration(personal_best.time_ms, decimals)}</p>
          <p className={styles.caption}>
            Fastest of {count(solve_count, 'solve')} ·{' '}
            <Link to={`/timer/history/${personal_best.solve_id}?session=all`}>
              {formatRecentDateTime(personal_best.solved_at)}
            </Link>
          </p>
        </section>
        <section aria-labelledby="mean" className={styles.card}>
          <h2 id="mean">Mean</h2>
          <p className={styles.number}>{formatDuration(mean_ms, decimals)}</p>
          <p className={styles.caption}>
            {timed === 1 ? 'Your only solve' : `Of all ${count(timed, 'solve')}`} with a time
            {dnf_count > 0 && <> · {count(dnf_count, 'DNF')} left out</>}
          </p>
        </section>
      </div>

      {averages.length > 0 && (
        <section aria-labelledby="best-averages" className={styles.card}>
          <h2 id="best-averages">Best averages</h2>
          <dl className={styles.averages}>
            {averages.map(({ metric, label, best }) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{best === DNF ? 'DNF' : formatDuration(best, decimals)}</dd>
                <dd className={styles.view}>
                  <Link
                    to={`/statistics/${metric.toLowerCase()}`}
                    state={FROM_PAGE}
                    preventScrollReset
                    className={styles.link}
                  >
                    View solves <span className="visually-hidden">of the best {label}</span>
                  </Link>
                </dd>
              </div>
            ))}
          </dl>
          <p className={styles.caption}>
            Your fastest solves in a row within one session. Mo3 is a plain mean; the others leave
            out the fastest and the slowest solves.
            {covered < solve_count && <> Only your newest {count(covered, 'solve')} count.</>}
          </p>
        </section>
      )}

      <SolveTimesChart points={points} mean={mean_ms} decimals={decimals} />

      <div className={styles.actions}>
        <ButtonLink to="/timer">Open timer</ButtonLink>
        <Link to="/timer/history?session=all" className={styles.link}>
          Solve history
        </Link>
      </div>
      <BestAverageDialog
        average={shown}
        personalBestId={personal_best.solve_id}
        onClose={closeAverage}
      />
    </WorkspacePage>
  );
}
