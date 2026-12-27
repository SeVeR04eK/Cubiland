import { t } from '@lingui/core/macro';
import { Trans } from '@lingui/react/macro';
import { keepPreviousData, useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { ChevronRight, Download, Upload, NotebookPen } from 'lucide-react';
import {
  type ReactNode,
  type Ref,
  type RefObject,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { Link, useLocation, useNavigate, useNavigationType, useParams } from 'react-router';

import { useTimeDecimals } from '@/features/settings';
import {
  formatResult,
  formatTime,
  HISTORY_PAGE,
  historyQuery,
  newerSolvesQuery,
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
import { ExportDialog } from './ExportDialog';
import { ImportDialog } from './ImportDialog';
import { SolveDetails, SolveDetailsLoading } from './SolveDetails';
import styles from './SolveHistoryPage.module.css';

/**
 * The user's saved solves, newest first. One of them is open beside the list:
 * the one in the address, /statistics/history/:solveId, or else the newest. The
 * list begins around the one that the user came for. On a phone a solve has a
 * page of its own.
 */
export function SolveHistoryPage() {
  usePageTitle(t`Solve history`);
  const { solveId } = useParams();
  const isPhone = usePhoneLayout();
  const navigate = useNavigate();
  const { sessions, session, source, puzzle, search, isPending } = useSessionFilter();
  const close = useDialogRoute({ pathname: '/statistics/history', search });
  const { withChanges, setPenalty, remove } = useSolveChanges();
  const [asked, setAsked] = useState<Solve | null>(null);
  const [isExporting, setIsExporting] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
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

  /** What the address named when the user came. */
  const [arrival, setArrival] = useState(() => solveId && { solveId, source });
  // Without a solve the newest one is open, and another session begins with its own.
  if (arrival && (!solveId || (sessions && source !== arrival.source))) {
    setArrival(undefined);
  }
  const around = isPhone || !arrival ? undefined : arrival.solveId;
  const newerSolves = useQuery({
    ...newerSolvesQuery(around ?? '', source),
    enabled: around !== undefined,
  });
  /** Whether it is known where the list begins. One that is not found has no place in it. */
  const hasStart = !around || newerSolves.data !== undefined;
  const start = around ? Math.max(0, (newerSolves.data ?? 0) - HISTORY_PAGE / 2) : 0;

  const history = useInfiniteQuery({
    ...historyQuery(source, start),
    enabled: hasStart,
    // The solves of the session before stay until the next ones are there.
    placeholderData: start === 0 ? keepPreviousData : undefined,
  });
  const isLoading = !hasStart || history.isPending;
  // Of all sessions with the cube, whichever is shown.
  const overview = useQuery(overviewQuery(puzzle));
  const personalBestId = overview.data?.personal_best?.solve_id;

  const pages = (hasStart && history.data?.pages) || [];
  /** How many newer solves the list leaves out. */
  const left = history.data?.pageParams[0]?.offset ?? start;
  // A solve saved meanwhile moves the others on, so that a page can repeat one.
  const solves = [
    ...new Map(pages.flatMap(({ items }) => items).map((solve) => [solve.id, solve])).values(),
  ].map(withChanges);
  // Not after a failure, which says nothing about the solves.
  const isEmpty =
    hasStart && history.data !== undefined && !history.isPlaceholderData && solves.length === 0;
  // All around it were deleted meanwhile, which says nothing about newer ones.
  if (isEmpty && arrival) setArrival(undefined);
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

  const openSession = sessions?.find(({ id }) => id === open?.session_id);
  const index = open ? solves.indexOf(open) : -1;
  /** How many newer solves its session has, if the list can tell. */
  let newer: number | undefined;
  if (open && index >= 0) {
    if (left === 0) newer = solves.slice(0, index).filter(isOfSession(open)).length;
    else if (session || sessions?.length === 1) newer = left + index;
  }
  const isCounted = open !== undefined && (isAsked || (index >= 0 && newer === undefined));
  const inSession = openSession?.solve_count;
  const counted = useQuery({ ...solveNumberQuery(open), enabled: isCounted });
  const number = isCounted
    ? counted.data
    : newer !== undefined && inSession !== undefined && inSession > newer
      ? inSession - newer
      : undefined;

  const sheetRef = useRef<HTMLElement>(null);
  const openRowRef = useCentred(around !== undefined && listed?.id === around);
  useSteadyList(sheetRef, `${source} ${start}`, left);

  const failure = loadFailure([newerSolves, history]);
  useFailureMessage(
    { title: t`Your solve history could not be updated` },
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
        isLoading={isPending || overview.isPending || (isCounted && counted.isPending)}
        sessionName={openSession?.name}
        puzzle={openSession?.puzzle}
        source={source}
        search={search}
        isPersonalBest={open.id === personalBestId}
        onPenalty={(penalty) => setPenalty(open, penalty)}
        onDelete={() => setAsked(open)}
      />
    );
  } else if (isMissing) {
    details = (
      <Problem title={t`This solve does not exist`} text={t`It may have been deleted.`}>
        <ButtonLink to={`/statistics/history${search}`} size="small">
          <Trans>Go to the newest solve</Trans>
        </ButtonLink>
      </Problem>
    );
  } else if (isAsked && loadFailure([loaded]).hasFailed) {
    details = (
      <Problem
        title={t`This solve did not load`}
        text={t`Check your connection, then load it again.`}
      >
        <Button size="small" onClick={() => void loaded.refetch()}>
          <Trans>Load again</Trans>
        </Button>
      </Problem>
    );
  } else if (solveId !== undefined || isLoading) {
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
  const importing = <ImportDialog open={isImporting} onClose={() => setIsImporting(false)} />;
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
        title={t`Your solve history did not load`}
        text={t`Your solves are safe. Check your connection, then load them again.`}
        actions={
          <>
            <Button loading={failure.isRetrying} loadingLabel={t`Loading`} onClick={failure.retry}>
              <Trans>Load again</Trans>
            </Button>
            <ButtonLink to="/timer" kind="secondary">
              <Trans>Open timer</Trans>
            </ButtonLink>
          </>
        }
      />
    );
  }
  if (isEmpty && !arrival) {
    return (
      <>
        <MatPage
          cube="lostCorner"
          title={session ? t`No solves in this session yet` : t`No solves yet`}
          text={t`Every solve that you save in the timer is listed here.`}
          actions={
            <>
              <ButtonLink to="/timer">
                <Trans>Open timer</Trans>
              </ButtonLink>
              <Button kind="secondary" onClick={() => setIsImporting(true)}>
                <Trans>Import from csTimer</Trans>
              </Button>
            </>
          }
        />
        {question}
        {importing}
      </>
    );
  }

  return (
    <main className={styles.page}>
      <section
        ref={sheetRef}
        data-ground="sheet"
        aria-busy={isLoading || history.isPlaceholderData}
        className={cx(styles.sheet, history.isPlaceholderData && styles.outdated)}
      >
        <div className={styles.head}>
          <h1 className={styles.title}>
            <Trans>Solve history</Trans>
          </h1>
          <div className={styles.files}>
            <Button
              kind="secondary"
              size="small"
              icon={<Upload size={18} />}
              onClick={() => setIsImporting(true)}
            >
              <Trans>Import</Trans>
            </Button>
            <Button
              kind="secondary"
              size="small"
              icon={<Download size={18} />}
              disabled={!sessions}
              onClick={() => setIsExporting(true)}
            >
              <Trans>Export</Trans>
            </Button>
          </div>
        </div>
        {!isLoading && history.hasPreviousPage && (
          <LinkButton
            className={styles.more}
            disabled={history.isFetchingPreviousPage || history.isFetchingNextPage}
            onClick={() => void history.fetchPreviousPage()}
          >
            {history.isFetchingPreviousPage
              ? t`Loading later days`
              : history.isFetchPreviousPageError
                ? t`Later days did not load. Try again`
                : t`Show later days`}
          </LinkButton>
        )}
        {isLoading ? (
          <HistoryLoading />
        ) : (
          groupByDay(solves, {
            hasNewer: history.hasPreviousPage,
            hasOlder: history.hasNextPage,
            isWhole: around !== undefined,
          }).map((day) => (
            <DayOfSolves
              key={formatLongDay(day.at)}
              day={day}
              names={names}
              openId={isPhone ? undefined : openId}
              openRowRef={openRowRef}
              personalBestId={personalBestId}
              search={search}
              isPhone={isPhone}
            />
          ))
        )}
        {!isLoading && history.hasNextPage && (
          <LinkButton
            className={styles.more}
            disabled={
              history.isFetchingNextPage ||
              history.isFetchingPreviousPage ||
              history.isPlaceholderData
            }
            onClick={() => void history.fetchNextPage()}
          >
            {history.isFetchingNextPage
              ? t`Loading earlier days`
              : history.isFetchNextPageError
                ? t`Earlier days did not load. Try again`
                : t`Show earlier days`}
          </LinkButton>
        )}
      </section>
      {!isPhone && (
        <section data-ground="mat" aria-label={t`Open solve`} className={styles.mat}>
          {/* It stays beside the list, however far that is scrolled. */}
          <div ref={detailsRef} className={styles.details}>
            {details}
          </div>
        </section>
      )}
      {question}
      {importing}
      {sessions && (
        <ExportDialog
          open={isExporting}
          onClose={() => setIsExporting(false)}
          sessions={sessions}
          session={session}
        />
      )}
    </main>
  );
}

const isOfSession =
  ({ session_id }: Solve) =>
  (solve: Solve) =>
    solve.session_id === session_id;

/**
 * Brings the row with this ref to the middle of the window, once it is there. Who
 * comes back to a list that already shows it finds that as it was.
 */
function useCentred(isThere: boolean): Ref<HTMLAnchorElement> {
  const rowRef = useRef<HTMLAnchorElement>(null);
  const isDone = useRef(false);
  // An address that was opened directly counts as a step back, but has no key.
  const isBack = useNavigationType() === 'POP';
  const isBackRef = useRef(useLocation().key !== 'default' && isBack);
  useLayoutEffect(() => {
    if (!isThere || isDone.current) return;
    // After the router has put the scroll position back, and before that is painted.
    const frame = requestAnimationFrame(() => {
      isDone.current = true;
      const row = rowRef.current;
      if (!row) return;
      const { top, bottom } = row.getBoundingClientRect();
      const isSeen = top >= 0 && bottom <= window.innerHeight;
      if (!isBackRef.current || !isSeen)
        row.scrollIntoView({ block: 'center', behavior: 'instant' });
    });
    return () => cancelAnimationFrame(frame);
  }, [isThere]);
  return rowRef;
}

/** Keeps the rows where the user sees them when newer ones appear above them. */
function useSteadyList(sheetRef: RefObject<HTMLElement | null>, list: string, left: number) {
  const before = useRef({ list, left, height: 0 });
  useLayoutEffect(() => {
    const height = sheetRef.current?.offsetHeight ?? 0;
    const { current } = before;
    if (current.list === list && left < current.left) window.scrollBy(0, height - current.height);
    before.current = { list, left, height };
  });
}

interface DayOfSolvesProps {
  day: Day;
  names: ReadonlyMap<string, string>;
  openId: string | undefined;
  openRowRef: Ref<HTMLAnchorElement>;
  personalBestId: string | undefined;
  /** Keeps the chosen session in the address. */
  search: string;
  isPhone: boolean;
}

function DayOfSolves({
  day,
  names,
  openId,
  openRowRef,
  personalBestId,
  search,
  isPhone,
}: DayOfSolvesProps) {
  const decimals = useTimeDecimals();
  const { at, solves, isPartial } = day;
  const mean = isPartial ? null : meanOf(solves);
  const sessions = sessionsOf(solves, names);
  const count = isPartial ? undefined : countOf(solves.length, 'solve');
  const title = isToday(at) ? t`Today` : formatLongDay(at);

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
        {mean !== null && (
          <p className={styles.mean}>
            <Trans>mean {formatTime(mean, decimals)}</Trans>
          </p>
        )}
      </div>
      <ol className={styles.solves}>
        {solves.map((solve) => {
          const isOpen = solve.id === openId;
          return (
            <li key={solve.id} className={styles.item}>
              <Link
                ref={isOpen ? openRowRef : undefined}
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
                  {(solve.note || solve.reconstruction) && (
                    <>
                      <NotebookPen aria-hidden="true" size={16} className={styles.noted} />
                      <span className="visually-hidden">
                        <Trans>with notes</Trans>
                      </span>
                    </>
                  )}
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
        <Trans>Loading your solves</Trans>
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
