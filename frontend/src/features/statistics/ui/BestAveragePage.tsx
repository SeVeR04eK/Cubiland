import { ph, plural, t } from '@lingui/core/macro';
import { Trans } from '@lingui/react/macro';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft } from 'lucide-react';
import { Link, useParams } from 'react-router';

import { useTimeDecimals } from '@/features/settings';
import { ShareButton, type SharedResult } from '@/features/sharing';
import {
  BigTime,
  type Decimals,
  formatAverage,
  formatResult,
  METRICS,
  overviewQuery,
  PersonalBestBadge,
  resultOf,
  SolveLink,
  solveNumberQuery,
  type SolveSource,
  type StatisticsResult,
  toAverage,
} from '@/features/solving';
import { spacedMoves } from '@/shared/lib/cubeState';
import { cx } from '@/shared/lib/cx';
import {
  formatClock,
  formatFullDay,
  formatLongDay,
  formatRecentDay,
  isToday,
} from '@/shared/lib/formatDate';
import { loadFailure } from '@/shared/lib/loadFailure';
import { numberWord } from '@/shared/lib/numberWords';
import { isPuzzle, type Puzzle, scrambledCube, titleFor } from '@/shared/lib/puzzles';
import { usePageTitle } from '@/shared/lib/usePageTitle';
import { Button, ButtonLink, CubeNet, MatPage, Skeleton } from '@/shared/ui';

import { bestSolvesQuery, type SolveOfAverage } from '../api/bestSolves';
import { type LeftOut, leftOutOf } from '../lib/leftOut';
import { useSessionFilter } from '../model/useSessionFilter';
import styles from './BestAveragePage.module.css';

type Average = (typeof METRICS)[number];

/** A cube for each solve, as long as they stand beside each other. */
const MOST_NETS = 5;

/** The solves of a best average, such as /statistics/ao5. */
export function BestAveragePage() {
  const { average: wanted } = useParams();
  const { search } = useSessionFilter();
  const average = METRICS.find(
    ({ metric, solves }) => solves > 1 && metric.toLowerCase() === wanted?.toLowerCase(),
  );
  usePageTitle(average ? t`Best ${average.label}` : t`Performance`);
  const back = (
    <ButtonLink to={`/statistics${search}`}>
      <Trans>Go to Performance</Trans>
    </ButtonLink>
  );

  if (!average) {
    return (
      <MatPage
        cube="lostCorner"
        title={t`There is no such average`}
        text={t`Performance lists all of them, from Mo3 to Ao100.`}
        actions={back}
      />
    );
  }
  return <SolvesOfAverage key={average.metric} average={average} />;
}

function SolvesOfAverage({ average }: { average: Average }) {
  const { sessions, source, puzzle, search } = useSessionFilter();
  const decimals = useTimeDecimals();
  const best = useQuery(bestSolvesQuery(average.metric, source));
  const personalBestId = useQuery(overviewQuery(puzzle)).data?.personal_best?.solve_id;
  const first = best.data?.solves[0];
  const number = useQuery(solveNumberQuery(first));

  const failure = loadFailure([best]);
  if (failure.hasFailed) {
    return (
      <MatPage
        cube="stuck"
        title={t`These solves did not load`}
        text={t`They are safe. Check your connection, then load them again.`}
        actions={
          <>
            <Button loading={failure.isRetrying} loadingLabel={t`Loading`} onClick={failure.retry}>
              <Trans>Load again</Trans>
            </Button>
            <ButtonLink to={`/statistics${search}`} kind="secondary">
              <Trans>Go to Performance</Trans>
            </ButtonLink>
          </>
        }
      />
    );
  }
  if (!best.data) return <AverageLoading average={average} puzzle={puzzle} search={search} />;

  const { result, solves } = best.data;
  if (!result || solves.length === 0) {
    return (
      <MatPage
        cube="lostCorner"
        title={t`No ${ph({ average: nameOf(average) })} yet`}
        text={t`It takes ${ph({ number: numberWord(average.solves) })} solves in a row in one session.`}
        actions={
          <>
            <ButtonLink to="/timer">
              <Trans>Open timer</Trans>
            </ButtonLink>
            <ButtonLink to={`/statistics${search}`} kind="secondary">
              <Trans>Go to Performance</Trans>
            </ButtonLink>
          </>
        }
      />
    );
  }

  const leftOut = leftOutOf(solves);
  const isLong = solves.some((solve) => formatResult(solve, decimals).length > 9);
  const session = sessions?.find(({ id }) => id === solves[0]!.session_id);
  return (
    <main className={styles.page}>
      <section data-ground="mat" className={styles.mat}>
        <BackLink search={search} />
        <h1 className={styles.title}>
          {titleFor(puzzle, t`Best ${ph({ average: nameOf(average) })}`)}
        </h1>
        <div className={styles.result}>
          <BigTime text={formatAverage(toAverage(result), decimals)} className={styles.time} />
          <p className={styles.rule}>{ruleOf(average)}</p>
        </div>
        {result.time_ms !== null && (
          <div className={styles.share}>
            <ShareButton
              result={toShare(average, result, solves, decimals, puzzle, isPuzzle(source))}
            />
          </div>
        )}
        {solves.length <= MOST_NETS && (
          <ol className={cx(styles.nets, isLong && styles.long)}>
            {solves.map((solve) => (
              <NetOf
                key={solve.id}
                solve={solve}
                puzzle={session?.puzzle}
                source={source}
                leftOut={leftOut.get(solve.id)}
                isPersonalBest={solve.id === personalBestId}
              />
            ))}
          </ol>
        )}
      </section>
      <section data-ground="sheet" aria-labelledby="solves" className={styles.sheet}>
        <h2 id="solves" className={styles.heading}>
          {theSolves(solves.length)}
        </h2>
        <ol className={styles.rows}>
          {solves.map((solve, index) => (
            <SolveRow
              key={solve.id}
              solve={solve}
              source={source}
              // They follow each other in their session.
              number={number.data && number.data + index}
              sessionName={session?.name}
              isPersonalBest={solve.id === personalBestId}
            />
          ))}
        </ol>
      </section>
    </main>
  );
}

const theSolves = (count: number) =>
  plural(count, {
    one: `The ${numberWord(count)} solve`,
    other: `The ${numberWord(count)} solves`,
  });

const nameOf = ({ metric, solves }: Average) =>
  metric === 'MO3' ? t`mean of 3` : t`average of ${solves}`;

/** What a picture of the average shows. */
function toShare(
  average: Average,
  result: StatisticsResult,
  solves: SolveOfAverage[],
  decimals: Decimals,
  puzzle: Puzzle,
  isRecord: boolean,
): SharedResult {
  const fastest = solves.reduce((best, solve) => (resultOf(solve) < resultOf(best) ? solve : best));
  return {
    title: titleFor(puzzle, t`Best ${ph({ average: nameOf(average) })}`),
    puzzle,
    isRecord,
    time: formatAverage(toAverage(result), decimals),
    // So many times would be too small to read.
    ...(solves.length > 12 && { note: t`The fastest in ${formatResult(fastest, decimals)}` }),
    solves: solves.map((solve) => {
      const time = formatResult(solve, decimals);
      return { time: solve.is_left_out ? `(${time})` : time, scramble: solve.scramble };
    }),
    date: formatFullDay(solves.at(-1)!.solved_at),
  };
}

function ruleOf({ solves, trim }: Average): string {
  if (trim === 0) return t`Every solve counts. The three together make the mean.`;
  const others = numberWord(solves - 2 * trim);
  const number = numberWord(trim);
  const leftOut =
    trim === 1
      ? t`The fastest and the slowest solve are left out.`
      : t`The ${number} fastest and the ${number} slowest solves are left out.`;
  return `${leftOut} ${t`The other ${others} make the average.`}`;
}

/** Beside the title on a phone, where the top bar has it. */
function BackLink({ search }: { search: string }) {
  return (
    <Link to={`/statistics${search}`} className={styles.back}>
      <ArrowLeft aria-hidden="true" size={20} />
      <Trans>Performance</Trans>
    </Link>
  );
}

interface SolveProps {
  solve: SolveOfAverage;
  /** What the statistics are about. */
  source: SolveSource;
  isPersonalBest: boolean;
}

interface NetProps extends SolveProps {
  /** Unknown until the sessions are loaded. */
  puzzle: Puzzle | undefined;
  leftOut: LeftOut | undefined;
}

function NetOf({ solve, source, puzzle, leftOut, isPersonalBest }: NetProps) {
  const decimals = useTimeDecimals();
  const result = formatResult(solve, decimals);
  const cube = solve.scramble && puzzle ? scrambledCube(solve.scramble, puzzle) : null;
  let role = t`Counts`;
  if (leftOut) role = leftOut === 'fastest' ? t`Fastest, left out` : t`Slowest, left out`;
  return (
    <li className={cx(leftOut && styles.leftOut)}>
      {cube ? <CubeNet state={cube} className={styles.net} /> : <span className={styles.net} />}
      <p className={styles.netTime}>
        <SolveLink solveId={solve.id} source={source}>
          {leftOut ? `(${result})` : result}
        </SolveLink>
      </p>
      <p className={styles.role}>
        {role}
        {isPersonalBest && <Trans>, personal best</Trans>}
      </p>
    </li>
  );
}

interface SolveRowProps extends SolveProps {
  /** Which one it is in its session; unknown while it loads. */
  number: number | undefined;
  sessionName: string | undefined;
}

function SolveRow({ solve, source, number, sessionName, isPersonalBest }: SolveRowProps) {
  const decimals = useTimeDecimals();
  const result = formatResult(solve, decimals);
  const clock = formatClock(solve.solved_at);
  return (
    <li className={styles.row}>
      <span className={styles.number}>{number}</span>
      <span className={cx(styles.rowTime, solve.is_left_out && styles.notCounted)}>
        <SolveLink solveId={solve.id} source={source}>
          {solve.is_left_out ? `(${result})` : result}
        </SolveLink>
        {isPersonalBest && <PersonalBestBadge />}
      </span>
      <span className={styles.scramble}>{solve.scramble && spacedMoves(solve.scramble)}</span>
      <span className={styles.session} title={sessionName}>
        {sessionName}
      </span>
      <time dateTime={solve.solved_at} className={styles.date}>
        {isToday(solve.solved_at) ? (
          t`Today`
        ) : (
          <>
            <span className={styles.largeOnly}>{formatLongDay(solve.solved_at)}</span>
            <span className={styles.phoneOnly}>{formatRecentDay(solve.solved_at)}</span>
          </>
        )}
        , {clock}
      </time>
    </li>
  );
}

interface AverageLoadingProps {
  average: Average;
  puzzle: Puzzle;
  search: string;
}

function AverageLoading({ average, puzzle, search }: AverageLoadingProps) {
  return (
    <main className={styles.page}>
      <p role="status" className="visually-hidden">
        <Trans>Loading the solves</Trans>
      </p>
      <div data-ground="mat" className={styles.mat}>
        <BackLink search={search} />
        <h1 className={styles.title}>
          {titleFor(puzzle, t`Best ${ph({ average: nameOf(average) })}`)}
        </h1>
        <div className={styles.result}>
          <Skeleton className={styles.timeShape} />
          <p className={styles.rule}>{ruleOf(average)}</p>
        </div>
        {average.solves <= MOST_NETS && (
          <div className={styles.nets}>
            {Array.from({ length: average.solves }, (_, index) => (
              <Skeleton key={index} className={styles.netShape} />
            ))}
          </div>
        )}
      </div>
      <div data-ground="sheet" className={styles.sheet}>
        <h2 className={styles.heading}>{theSolves(average.solves)}</h2>
        <div className={styles.rows}>
          {Array.from({ length: average.solves }, (_, index) => (
            <div key={index} className={styles.row}>
              <Skeleton width={24} className={styles.number} />
              <Skeleton width={84} className={styles.rowTime} />
              <Skeleton width="80%" className={styles.scramble} />
            </div>
          ))}
        </div>
      </div>
    </main>
  );
}
