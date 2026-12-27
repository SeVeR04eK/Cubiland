import { plural, t } from '@lingui/core/macro';
import { Plural, Trans } from '@lingui/react/macro';
import { useQuery } from '@tanstack/react-query';

import { useTimeDecimals } from '@/features/settings';
import { formatTime, overviewQuery, sourceSearch } from '@/features/solving';
import { cx } from '@/shared/lib/cx';
import { isToday } from '@/shared/lib/formatDate';
import { isPuzzle } from '@/shared/lib/puzzles';
import { usePageTitle } from '@/shared/lib/usePageTitle';
import { Button, ButtonLink, MatPage, RecordTag, useFailureMessage } from '@/shared/ui';

import type { TrendPoint } from '../api/trends';
import { nextAverageTitle, progressOf, progressTitle } from '../lib/progress';
import { useSessionFilter } from '../model/useSessionFilter';
import { useStatistics } from '../model/useStatistics';
import { BestTimes, FirstTimes } from './BestTimes';
import { Distribution } from './Distribution';
import { LockedMonths } from './LockedMonths';
import { Months } from './Months';
import styles from './PerformancePage.module.css';
import { PerformanceLoading } from './PerformanceLoading';
import { SolveTimesChart } from './SolveTimesChart';
import { StepTimes } from './StepTimes';

/** The user's saved solves in numbers and over time, of a session or a cube. */
export function PerformancePage() {
  usePageTitle(t`Performance`);
  const { sessions, source: chosen, puzzle } = useSessionFilter();
  const decimals = useTimeDecimals();
  const { statistics, isOutdated, failure, isError } = useStatistics(chosen);
  const personalBest = useQuery(overviewQuery(puzzle)).data?.personal_best;

  useFailureMessage(
    { title: t`Your statistics could not be updated` },
    !failure.hasFailed && isError,
    failure.retry,
  );

  if (failure.hasFailed) {
    return (
      <MatPage
        cube="stuck"
        title={t`Your statistics did not load`}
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
  if (!statistics) return <PerformanceLoading />;

  const { source, overview, times, trends, steps, months } = statistics;
  const session = sessions?.find(({ id }) => id === source);
  const { solve_count, dnf_count, personal_best: best, mean_ms } = overview;
  const { metrics, distribution, solve_count: covered } = times;
  const { points } = trends;
  const pageProps = {
    'aria-busy': isOutdated,
    className: cx(styles.page, isOutdated && styles.outdated),
  };

  // An average never has solves of several sessions, so only the longest counts.
  const longest = isPuzzle(source)
    ? longestOf(sessions?.filter((item) => item.puzzle === source))
    : undefined;
  const solveCount = longest ? longest.solve_count : solve_count;
  const list = {
    title: session ? t`Best times in this session` : t`Best times`,
    metrics,
    solveCount,
    bestSolveId: best?.solve_id,
    search: sourceSearch(source),
  };

  if (!best || mean_ms === null || !points.some(({ ao12 }) => ao12)) {
    const isSpread = longest !== undefined && longest.solve_count < solve_count;
    return (
      <main {...pageProps}>
        <section data-ground="mat" className={styles.first}>
          <div className={styles.about}>
            <h1 className={styles.firstTitle}>
              {solve_count === 0
                ? session
                  ? t`No solves in this session yet`
                  : t`No solves yet`
                : nextAverageTitle(metrics, solveCount)}
            </h1>
            <p className={styles.lead}>
              {solve_count === 0
                ? t`Your best times and how much faster you get show up here.`
                : best
                  ? isLast(best.solved_at, points)
                    ? t`Your last solve was your fastest so far: ${formatTime(best.time_ms, decimals)}.`
                    : t`Your fastest solve so far is ${formatTime(best.time_ms, decimals)}.`
                  : t`So far every solve is a DNF, so there is no time to show.`}{' '}
              {isSpread &&
                t`An average takes its solves from one session, and ${longest.name} has the most.`}
            </p>
          </div>
          <ButtonLink to="/timer" className={styles.action}>
            <Trans>Open timer</Trans>
          </ButtonLink>
        </section>
        <div data-ground="sheet" className={styles.firstSheet}>
          <FirstTimes {...list} />
        </div>
      </main>
    );
  }

  const timed = solve_count - dnf_count;
  const progress = progressOf(points);
  const largest = Math.max(...points.map((point) => point.solve_count));
  return (
    <main {...pageProps}>
      <section data-ground="mat" className={styles.mat}>
        <div className={styles.about}>
          <h1 className={styles.title}>
            {progress ? progressTitle(progress) : t`No average of 12 with a time yet`}
          </h1>
          <p className={styles.lead}>
            {!progress
              ? t`Two DNFs among 12 solves in a row leave the average without one.`
              : progress.isFirst
                ? t`It is ${formatTime(progress.to, decimals)}. The next solves show whether you get faster.`
                : t`Your average of 12 went from ${formatTime(progress.from, decimals)} to ${formatTime(progress.to, decimals)}.`}{' '}
            {largest > 1 &&
              plural(largest, {
                one: 'A sticker is the mean of up to # solve.',
                other: 'A sticker is the mean of up to # solves.',
              })}
          </p>
        </div>
        <dl className={styles.numbers}>
          <div>
            <dt>
              {!personalBest || personalBest.solve_id === best.solve_id
                ? t`Personal best`
                : t`Best in this session`}
            </dt>
            <dd>
              {formatTime(best.time_ms, decimals)}
              {isToday(best.solved_at) && (
                <RecordTag className={styles.tag}>
                  <Trans>
                    New<span className={styles.largeOnly}> today</span>
                  </Trans>
                </RecordTag>
              )}
            </dd>
          </div>
          <div>
            <dt>
              <Plural
                value={timed}
                one={
                  <Trans>
                    Mean of #<span className={styles.largeOnly}> solve</span>
                  </Trans>
                }
                other={
                  <Trans>
                    Mean of #<span className={styles.largeOnly}> solves</span>
                  </Trans>
                }
              />
            </dt>
            <dd>{formatTime(mean_ms, decimals)}</dd>
          </div>
        </dl>
        <SolveTimesChart
          points={points}
          best={best.time_ms}
          mean={mean_ms}
          decimals={decimals}
          className={styles.chart}
        />
      </section>
      <div data-ground="sheet" className={styles.sheet}>
        <div>
          <BestTimes {...list} />
          {covered < solve_count && (
            <p className={styles.note}>
              {plural(covered, {
                one: 'The averages are those of your newest solve.',
                other: 'The averages are those of your newest # solves.',
              })}
            </p>
          )}
        </div>
        {distribution && <Distribution {...distribution} />}
        {months ? (
          <Months months={months} className={styles.wide} />
        ) : (
          <LockedMonths className={styles.wide} />
        )}
        {steps.steps.length > 0 && <StepTimes {...steps} className={styles.wide} />}
      </div>
    </main>
  );
}

const longestOf = <Session extends { solve_count: number }>(sessions: Session[] | undefined) =>
  sessions?.toSorted((a, b) => b.solve_count - a.solve_count)[0];

const isLast = (solvedAt: string, points: TrendPoint[]) =>
  Date.parse(points.at(-1)?.last_solved_at ?? '') === Date.parse(solvedAt);
