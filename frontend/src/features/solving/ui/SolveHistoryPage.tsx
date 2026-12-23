import { useInfiniteQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router';

import { useAuthStore } from '@/features/identity';
import { useTimeDecimals } from '@/features/settings';
import { cx } from '@/shared/lib/cx';
import {
  Button,
  ButtonLink,
  EmptyState,
  ErrorState,
  LoadingState,
  StatusMessage,
  toast,
  WorkspacePage,
} from '@/shared/ui';

import { historyQuery } from '../api/queries';
import type { Solve } from '../api/types';
import { formatRecentDateTime } from '../lib/formatDate';
import { formatResult } from '../lib/formatTime';
import { saveUnsavedSolves, useUnsavedSolves } from '../model/unsavedSolves';
import { useCurrentSession } from '../model/useCurrentSession';
import { SolveDialog } from './SolveDialog';
import styles from './SolveHistory.module.css';
import { TimerTabs } from './TimerTabs';
import { UnsavedNote } from './UnsavedNote';

/** Stands for every session in the address: /timer/history?session=all. */
const ALL_SESSIONS = 'all';

/** The state of the details that were opened from the list, which is one step back. */
interface DetailsState {
  fromList?: boolean;
}
const FROM_LIST: DetailsState = { fromList: true };

/**
 * The user's saved solves, newest first: those of the timer's current session,
 * unless another choice is in the address. The details of one open over the
 * list and have their own address, /timer/history/:solveId.
 */
export function SolveHistoryPage() {
  const { solveId } = useParams();
  const { key, search, state } = useLocation();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const queryClient = useQueryClient();
  const headingRef = useRef<HTMLHeadingElement>(null);

  const userId = useAuthStore((state) => state.user?.id);
  const saving = useUnsavedSolves((state) => state.saving);
  const allUnsaved = useUnsavedSolves((state) => state.solves);
  const unsaved = allUnsaved.filter((solve) => solve.user_id === userId).length;

  const { sessions, sessionId: currentId } = useCurrentSession(userId);
  const wanted = searchParams.get('session');
  // An address can name a session that is deleted by now.
  const isDeleted = sessions.data?.some(({ id }) => id === wanted) === false;
  /** null for all sessions. */
  const sessionId =
    wanted === ALL_SESSIONS ? null : wanted === null || isDeleted ? currentId : wanted;
  // Without a remembered choice, it takes the sessions to know the current one.
  const isKnown = sessionId !== null || wanted === ALL_SESSIONS || sessions.isSuccess;
  const history = useInfiniteQuery({
    ...historyQuery(sessionId),
    enabled: isKnown,
    // The table stays in place while another session loads.
    placeholderData: (previous) => previous,
  });

  const sessionNames = new Map(sessions.data?.map(({ id, name }) => [id, name]));
  const pages = history.data?.pages ?? [];
  // A solve saved meanwhile moves the others on, so that a page can repeat one.
  const solves = [
    ...new Map(pages.flatMap(({ items }) => items).map((solve) => [solve.id, solve])).values(),
  ];
  const total = pages.at(-1)?.pagination.total ?? 0;
  const failed = !history.data && (isKnown ? history.isError : sessions.isError);
  const retry = () => void (isKnown ? history.refetch() : sessions.refetch());

  // While another list loads, the one before it stays in place. That one being
  // empty says nothing about the next.
  const isEmpty = history.data && !history.isPlaceholderData && solves.length === 0;

  // Going back takes a moment. A second click on Close must not go further.
  const goingBack = useRef(false);
  useEffect(() => {
    goingBack.current = false;
  }, [key]);

  function closeDetails() {
    if ((state as DetailsState | null)?.fromList) {
      if (goingBack.current) return;
      goingBack.current = true;
      void navigate(-1);
    } else {
      void navigate(
        { pathname: '/timer/history', search },
        { replace: true, preventScrollReset: true },
      );
    }
  }

  let page;
  if (failed && wanted === null) {
    page = (
      <main className={styles.state}>
        <ErrorState
          headingLevel={1}
          title="Solve history"
          message="Your solve history could not be loaded."
          onRetry={retry}
        />
      </main>
    );
  } else if (history.isPending && wanted === null) {
    page = (
      <main className={styles.state}>
        <LoadingState
          headingLevel={1}
          title="Solve history"
          description="Loading your solve history…"
        />
      </main>
    );
  } else if (
    isEmpty &&
    unsaved === 0 &&
    // Another session may have solves.
    (sessionId === null || sessions.data?.length === 1)
  ) {
    page = (
      <main className={styles.state}>
        <EmptyState
          headingLevel={1}
          title="Solve history"
          description="No solves saved yet. Use the timer to record your first solve."
          action={<ButtonLink to="/timer">Open timer</ButtonLink>}
        />
      </main>
    );
  } else {
    page = (
      <WorkspacePage title="Solve history" subtitle="Your saved solves, all in one place.">
        <TimerTabs />
        <section aria-labelledby="saved-solves" className={styles.card}>
          <div className={styles.heading}>
            <h2 id="saved-solves" ref={headingRef} tabIndex={-1} className={styles.title}>
              Saved solves
            </h2>
            {sessions.data && sessions.data.length > 1 && (
              <div className={styles.filter}>
                <select
                  aria-label="Session"
                  value={sessionId ?? ALL_SESSIONS}
                  onChange={({ target }) =>
                    setSearchParams(
                      { session: target.value },
                      { replace: true, preventScrollReset: true },
                    )
                  }
                >
                  <option value={ALL_SESSIONS}>All sessions</option>
                  {sessions.data.map(({ id, name }) => (
                    <option key={id} value={id}>
                      {name}
                    </option>
                  ))}
                </select>
                <ChevronDown aria-hidden="true" size={20} />
              </div>
            )}
          </div>

          {unsaved > 0 && !saving && (
            <UnsavedNote
              count={unsaved}
              onRetry={() => userId && void saveUnsavedSolves(queryClient, userId)}
            />
          )}

          {solves.length > 0 ? (
            <>
              <table
                aria-labelledby="saved-solves"
                aria-busy={history.isPlaceholderData}
                className={cx(styles.table, history.isPlaceholderData && styles.outdated)}
              >
                <thead>
                  <tr>
                    <th scope="col">Recorded at</th>
                    <th scope="col" className={styles.sessionColumn}>
                      Session
                    </th>
                    <th scope="col" className={styles.durationColumn}>
                      Duration
                    </th>
                    <th scope="col" className={styles.detailsColumn}>
                      <span className="visually-hidden">Details</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {solves.map((solve) => (
                    <SolveRow
                      key={solve.id}
                      solve={solve}
                      sessionName={sessionNames.get(solve.session_id)}
                      search={search}
                    />
                  ))}
                </tbody>
              </table>
              {history.hasNextPage && (
                <div className={styles.more}>
                  <Button
                    kind="secondary"
                    loading={history.isFetchingNextPage}
                    disabled={history.isPlaceholderData}
                    loadingLabel="Loading…"
                    onClick={() => void history.fetchNextPage()}
                  >
                    Show more
                  </Button>
                  {history.isFetchNextPageError ? (
                    <StatusMessage tone="error">More solves could not be loaded.</StatusMessage>
                  ) : (
                    <p>
                      {solves.length} of {total} solves
                    </p>
                  )}
                </div>
              )}
            </>
          ) : isEmpty ? (
            <p className={styles.empty}>
              {sessionId !== null && sessions.data && sessions.data.length > 1
                ? 'No solves in this session yet.'
                : 'No solves saved yet.'}
            </p>
          ) : failed ? (
            <div className={styles.failed}>
              <StatusMessage tone="error">These solves could not be loaded.</StatusMessage>
              <Button kind="secondary" onClick={retry}>
                Retry
              </Button>
            </div>
          ) : (
            <p role="status" className={styles.empty}>
              Loading these solves…
            </p>
          )}
        </section>
      </WorkspacePage>
    );
  }

  return (
    <>
      {page}
      <SolveDialog
        solveId={solveId}
        listed={solves.find(({ id }) => id === solveId)}
        sessionNames={sessionNames}
        onClose={closeDetails}
        onDeleted={() => {
          closeDetails();
          // The link that opened the details goes with its row.
          headingRef.current?.focus({ preventScroll: true });
          toast.success('Solve deleted');
        }}
      />
    </>
  );
}

interface SolveRowProps {
  solve: Solve;
  /** Unknown while the sessions load. */
  sessionName: string | undefined;
  /** Keeps the chosen session in the address. */
  search: string;
}

function SolveRow({ solve, sessionName, search }: SolveRowProps) {
  const decimals = useTimeDecimals();
  const recordedAt = formatRecentDateTime(solve.solved_at);
  const result = formatResult(solve, decimals);

  return (
    <tr>
      <td>
        <time dateTime={solve.solved_at}>{recordedAt}</time>
        <span className={styles.sessionBelow}>{sessionName}</span>
      </td>
      <td className={styles.sessionColumn}>{sessionName}</td>
      <td className={styles.duration}>{result}</td>
      <td>
        <Link
          to={{ pathname: `/timer/history/${solve.id}`, search }}
          state={FROM_LIST}
          preventScrollReset
          className={styles.details}
        >
          <span className={styles.detailsText}>View details</span>{' '}
          <span className="visually-hidden">
            of {result}, {recordedAt}
          </span>
          <ChevronRight aria-hidden="true" size={20} className={styles.chevron} />
        </Link>
      </td>
    </tr>
  );
}
