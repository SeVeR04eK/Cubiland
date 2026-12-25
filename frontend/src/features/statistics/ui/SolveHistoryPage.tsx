import { keepPreviousData, useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { ChevronRight } from 'lucide-react';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';

import { useTimeDecimals } from '@/features/settings';
import {
  formatResult,
  formatTime,
  historyQuery,
  overviewQuery,
  PersonalBestBadge,
  type Solve,
  solveNumberQuery,
  solveQuery,
  useSolveChanges,
} from '@/features/solving';
import { ApiError } from '@/services/api';
import { countOf } from '@/shared/lib/countOf';
import { spacedMoves } from '@/shared/lib/cubeState';
import { cx } from '@/shared/lib/cx';
import { formatClock, formatLongDay, isToday } from '@/shared/lib/formatDate';
import { loadFailure } from '@/shared/lib/loadFailure';
import { FROM_PAGE, useDialogRoute } from '@/shared/lib/useDialogRoute';
import { usePageTitle } from '@/shared/lib/usePageTitle';
import { usePhoneLayout } from '@/shared/lib/usePhoneLayout';
import { Button, ButtonLink, LinkButton, MatPage, Skeleton, useFailureMessage } from '@/shared/ui';

import { type Day, groupByDay, meanOf, sessionsOf } from '../lib/days';
import { useSessionFilter } from '../model/useSessionFilter';
import { DeleteQuestion } from './DeleteQuestion';
import { SolveDetails, SolveDetailsLoading } from './SolveDetails';
import styles from './SolveHistoryPage.module.css';

/**
 * The user's saved solves, newest first. One of them is open beside the list:
 * the one in the address, /statistics/history/:solveId, or else the newest. On
 * a phone it has a page of its own.
 */
export function SolveHistoryPage() {
  usePageTitle('Solve history');
  const { solveId } = useParams();
  const isPhone = usePhoneLayout();
  const navigate = useNavigate();
  const { sessions, session, sessionId, search, isPending } = useSessionFilter();
  const close = useDialogRoute({ pathname: '/statistics/history', search });
  const { withChanges, setPenalty, remove } = useSolveChanges();
  const [asked, setAsked] = useState<Solve | null>(null);
  /** The list forgets a deleted solve a moment before the address leaves it. */
  const [deleted, setDeleted] = useState<Solve | null>(null);
  // Whoever comes back to that address finds that it does not exist.
  if (deleted && deleted.id !== solveId) setDeleted(null);
  /** Where the user is when a request ends. */
  const placeRef = useRef<string>(undefined);
  useEffect(() => {
    placeRef.current = solveId;
    return () => {
      placeRef.current = undefined;
    };
  }, [solveId]);

  const history = useInfiniteQuery({
    ...historyQuery(sessionId),
    // The solves of the session before stay until the next ones are there.
    placeholderData: keepPreviousData,
  });
  // Of all sessions, whichever is shown.
  const overview = useQuery(overviewQuery(null));
  const personalBestId = overview.data?.personal_best?.solve_id;

  const pages = history.data?.pages ?? [];
  // A solve saved meanwhile moves the others on, so that a page can repeat one.
  const solves = [
    ...new Map(pages.flatMap(({ items }) => items).map((solve) => [solve.id, solve])).values(),
  ].map(withChanges);
  const listed = solves.find(({ id }) => id === solveId);

  const leaving = !listed && deleted?.id === solveId ? deleted : undefined;
  const isAsked = solveId !== undefined && !listed && !leaving;
  const loaded = useQuery({ ...solveQuery(solveId ?? ''), enabled: isAsked });
  const isMissing = loaded.error instanceof ApiError && loaded.error.status === 404;
  const asLoaded = loaded.data && !isMissing ? withChanges(loaded.data) : undefined;
  const open =
    solveId === undefined ? (isPhone ? undefined : solves[0]) : (listed ?? leaving ?? asLoaded);

  const detailsRef = useRef<HTMLDivElement>(null);
  const openId = open?.id;
  useEffect(() => {
    // The next solve is seen from its top.
    if (openId && detailsRef.current) detailsRef.current.scrollTop = 0;
  }, [openId]);

  // The list has every newer solve, so the place of a listed one is known.
  const index = open ? solves.indexOf(open) : -1;
  const newer = open && index >= 0 ? solves.slice(0, index).filter(isOfSession(open)) : undefined;
  const inSession = sessions?.find(({ id }) => id === open?.session_id)?.solve_count;
  const counted = useQuery({ ...solveNumberQuery(open), enabled: isAsked && open !== undefined });
  const number = isAsked
    ? counted.data
    : newer && inSession !== undefined && inSession > newer.length
      ? inSession - newer.length
      : undefined;

  const failure = loadFailure([history]);
  useFailureMessage(
    { title: 'Your solve history could not be updated' },
    history.isRefetchError,
    () => void history.refetch(),
  );

  async function removeAsked(solve: Solve) {
    if (solve.id === solveId) setDeleted(solve);
    try {
      await remove(solve);
    } catch (error) {
      setDeleted(null);
      throw error;
    }
    setAsked(null);
    if (placeRef.current !== solve.id) return;
    const next = index < 0 ? undefined : (solves[index + 1] ?? solves[index - 1]);
    if (isPhone || !next) close();
    else {
      void navigate(
        { pathname: `/statistics/history/${next.id}`, search },
        { replace: true, preventScrollReset: true },
      );
    }
  }

  const names = new Map(sessions?.map(({ id, name }) => [id, name]));
  let details: ReactNode = null;
  if (open) {
    details = (
      <SolveDetails
        solve={open}
        number={number}
        isLoading={isPending || overview.isPending || (isAsked && counted.isPending)}
        sessionName={names.get(open.session_id)}
        sessionId={sessionId}
        search={search}
        isPersonalBest={open.id === personalBestId}
        onPenalty={(penalty) => setPenalty(open, penalty)}
        onDelete={() => setAsked(open)}
      />
    );
  } else if (isMissing) {
    details = (
      <Problem title="This solve does not exist" text="It may have been deleted.">
        <ButtonLink to={`/statistics/history${search}`} size="small">
          Go to the newest solve
        </ButtonLink>
      </Problem>
    );
  } else if (isAsked && loadFailure([loaded]).hasFailed) {
    details = (
      <Problem title="This solve did not load" text="Check your connection, then load it again.">
        <Button size="small" onClick={() => void loaded.refetch()}>
          Load again
        </Button>
      </Problem>
    );
  } else if (solveId !== undefined || history.isPending) {
    details = <SolveDetailsLoading />;
  }

  const question = (
    <DeleteQuestion
      solve={asked}
      sessionName={asked ? names.get(asked.session_id) : undefined}
      onDelete={removeAsked}
      onClose={() => setAsked(null)}
    />
  );
  if (isPhone && solveId !== undefined) {
    return (
      <main data-ground="mat" className={styles.phoneDetails}>
        {details}
        {question}
      </main>
    );
  }

  if (failure.hasFailed) {
    return (
      <MatPage
        cube="stuck"
        title="Your solve history did not load"
        text="Your solves are safe. Check your connection, then load them again."
        actions={
          <>
            <Button loading={failure.isRetrying} loadingLabel="Loading" onClick={failure.retry}>
              Load again
            </Button>
            <ButtonLink to="/timer" kind="secondary">
              Open timer
            </ButtonLink>
          </>
        }
      />
    );
  }
  if (history.data && !history.isPlaceholderData && solves.length === 0) {
    return (
      <>
        <MatPage
          cube="lostCorner"
          title={session ? 'No solves in this session yet' : 'No solves yet'}
          text="Every solve that you save in the timer is listed here."
          actions={<ButtonLink to="/timer">Open timer</ButtonLink>}
        />
        {question}
      </>
    );
  }

  return (
    <main className={styles.page}>
      <section
        data-ground="sheet"
        aria-busy={history.isPending || history.isPlaceholderData}
        className={cx(styles.sheet, history.isPlaceholderData && styles.outdated)}
      >
        <h1 className={styles.title}>Solve history</h1>
        {history.isPending ? (
          <HistoryLoading />
        ) : (
          groupByDay(solves, history.hasNextPage).map((day) => (
            <DayOfSolves
              key={formatLongDay(day.at)}
              day={day}
              names={names}
              openId={isPhone ? undefined : openId}
              personalBestId={personalBestId}
              search={search}
              isPhone={isPhone}
            />
          ))
        )}
        {history.hasNextPage && (
          <LinkButton
            className={styles.more}
            disabled={history.isFetchingNextPage || history.isPlaceholderData}
            onClick={() => void history.fetchNextPage()}
          >
            {history.isFetchingNextPage
              ? 'Loading earlier days'
              : history.isFetchNextPageError
                ? 'Earlier days did not load. Try again'
                : 'Show earlier days'}
          </LinkButton>
        )}
      </section>
      {!isPhone && (
        <section data-ground="mat" aria-label="Open solve" className={styles.mat}>
          {/* It stays beside the list, however far that is scrolled. */}
          <div ref={detailsRef} className={styles.details}>
            {details}
          </div>
        </section>
      )}
      {question}
    </main>
  );
}

const isOfSession =
  ({ session_id }: Solve) =>
  (solve: Solve) =>
    solve.session_id === session_id;

interface DayOfSolvesProps {
  day: Day;
  names: ReadonlyMap<string, string>;
  openId: string | undefined;
  personalBestId: string | undefined;
  /** Keeps the chosen session in the address. */
  search: string;
  isPhone: boolean;
}

function DayOfSolves({ day, names, openId, personalBestId, search, isPhone }: DayOfSolvesProps) {
  const decimals = useTimeDecimals();
  const { at, solves, isPartial } = day;
  const mean = isPartial ? null : meanOf(solves);
  const sessions = sessionsOf(solves, names);
  const count = isPartial ? undefined : countOf(solves.length, 'solve');
  const title = isToday(at) ? 'Today' : formatLongDay(at);

  return (
    <section aria-label={title} className={styles.day}>
      <div className={styles.dayHead}>
        <h2 className={styles.dayTitle}>{title}</h2>
        <p className={styles.about}>
          <span className={styles.sessions} title={sessions}>
            {sessions}
          </span>
          {count && (sessions ? `, ${count}` : count)}
        </p>
        {mean !== null && <p className={styles.mean}>mean {formatTime(mean, decimals)}</p>}
      </div>
      <ol className={styles.solves}>
        {solves.map((solve) => {
          const isOpen = solve.id === openId;
          return (
            <li key={solve.id} className={styles.item}>
              <Link
                to={{ pathname: `/statistics/history/${solve.id}`, search }}
                state={isPhone ? FROM_PAGE : undefined}
                // Going through the solves is one step for the way back.
                replace={!isPhone}
                preventScrollReset={!isPhone}
                aria-current={isOpen || undefined}
                data-ground={isOpen ? 'mat' : undefined}
                className={cx(styles.solve, isOpen && styles.open)}
              >
                <span className={cx(styles.time, solve.penalty === 'DNF' && styles.dnf)}>
                  {formatResult(solve, decimals)}
                  {solve.id === personalBestId && <PersonalBestBadge />}
                </span>
                <span aria-hidden="true" className={styles.scramble}>
                  {solve.scramble && spacedMoves(solve.scramble)}
                </span>
                <time dateTime={solve.solved_at} className={styles.clock}>
                  {formatClock(solve.solved_at)}
                </time>
                <ChevronRight aria-hidden="true" size={20} className={styles.chevron} />
              </Link>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

function HistoryLoading() {
  return (
    <>
      <p role="status" className="visually-hidden">
        Loading your solves
      </p>
      {[6, 5, 4].map((count) => (
        <div key={count} className={styles.day}>
          <div className={styles.dayHead}>
            <Skeleton width={120} height={24} />
            <span className={styles.about} />
            <Skeleton width={90} />
          </div>
          <div className={styles.solves}>
            {Array.from({ length: count }, (_, index) => (
              <div key={index} className={styles.item}>
                <div className={styles.solve}>
                  <Skeleton width={56} />
                  <Skeleton width="78%" className={styles.scramble} />
                  <Skeleton width={40} />
                </div>
              </div>
            ))}
          </div>
        </div>
      ))}
    </>
  );
}

function Problem({ title, text, children }: { title: string; text: string; children: ReactNode }) {
  return (
    <div role="alert" className={styles.problem}>
      <h2>{title}</h2>
      <p>{text}</p>
      {children}
    </div>
  );
}
