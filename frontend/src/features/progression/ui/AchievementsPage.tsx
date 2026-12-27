import { plural, t } from '@lingui/core/macro';
import { Trans } from '@lingui/react/macro';
import { useQuery } from '@tanstack/react-query';

import { cubeStateFromMoves } from '@/shared/lib/cubeState';
import { formatDay } from '@/shared/lib/formatDate';
import { loadFailure } from '@/shared/lib/loadFailure';
import { numberWordCapital } from '@/shared/lib/numberWords';
import { usePageTitle } from '@/shared/lib/usePageTitle';
import { Cube, Skeleton } from '@/shared/ui';

import { type Achievement, achievementsQuery } from '../api/achievementsApi';
import { ACHIEVEMENTS, earnedOf, nextOf, progressText, taskOf } from '../lib/achievements';
import styles from './AchievementsPage.module.css';
import { NotLoaded } from './NotLoaded';
import { StarCount } from './StarCount';

/** The patterns that the user has earned, and what brings the next ones. */
export function AchievementsPage() {
  usePageTitle(t`Achievements`);
  const query = useQuery(achievementsQuery());
  const failure = loadFailure([query]);
  if (failure.hasFailed) {
    return <NotLoaded isRetrying={failure.isRetrying} onRetry={failure.retry} />;
  }
  if (!query.data) return <AchievementsLoading />;

  const earned = earnedOf(query.data.items);
  const next = nextOf(query.data.items);
  return (
    <div data-ground="sheet" className={styles.sheet}>
      <section aria-labelledby="earned">
        <div className={styles.heading}>
          <h2 id="earned" className={styles.title}>
            {earned.length === 0
              ? t`No patterns yet`
              : plural(earned.length, {
                  one: `${numberWordCapital(earned.length)} pattern earned`,
                  other: `${numberWordCapital(earned.length)} patterns earned`,
                })}
          </h2>
          <p className={styles.lead}>
            <Trans>Every achievement teaches your cube a new pattern.</Trans>
          </p>
        </div>
        {earned.length > 0 && (
          <ul className={styles.earned}>
            {earned.map((item) => (
              <EarnedAchievement key={item.achievement} item={item} earnedAt={item.earned_at} />
            ))}
          </ul>
        )}
      </section>
      {next.length > 0 && (
        <section aria-labelledby="next">
          <h2 id="next" className={styles.title}>
            {earned.length === 0 ? t`Your first ones` : t`Next ones`}
          </h2>
          <ul className={styles.next}>
            {next.map((item) => (
              <NextAchievement key={item.achievement} item={item} />
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function EarnedAchievement({ item, earnedAt }: { item: Achievement; earnedAt: string }) {
  const { name, pattern } = ACHIEVEMENTS[item.achievement];
  return (
    <li className={styles.achievement}>
      <Cube state={cubeStateFromMoves(pattern.moves)} ground="sheet" className={styles.cube} />
      <div>
        <div className={styles.line}>
          <h3 className={styles.name}>{name}</h3>
          <StarCount stars={item.stars} />
        </div>
        <p className={styles.task}>
          {taskOf(item)}
          <span className={styles.day}>
            , <time dateTime={earnedAt}>{formatDay(earnedAt)}</time>
          </span>
          .
        </p>
        <p className={styles.pattern}>{pattern.name}</p>
        <p className={styles.moves}>{pattern.moves}</p>
      </div>
    </li>
  );
}

function NextAchievement({ item }: { item: Achievement }) {
  const { name, pattern } = ACHIEVEMENTS[item.achievement];
  const isCounted = item.unit !== 'MILLISECONDS';
  return (
    <li className={styles.row}>
      <Cube
        pale
        state={cubeStateFromMoves(pattern.moves)}
        ground="sheet"
        className={styles.rowCube}
      />
      <div className={styles.rowAbout}>
        <h3 className={styles.name}>{name}</h3>
        <p className={styles.rowTask}>{taskOf(item)}.</p>
      </div>
      <div className={styles.progress}>
        <p>{progressText(item)}</p>
        {isCounted && (
          <div aria-hidden="true" className={styles.bar}>
            <div
              className={styles.done}
              style={{ width: `${(100 * (item.current ?? 0)) / Math.max(1, item.target)}%` }}
            />
          </div>
        )}
      </div>
      <StarCount stars={item.stars} className={styles.rowStars} />
    </li>
  );
}

function AchievementsLoading() {
  return (
    <div data-ground="sheet" className={styles.sheet}>
      <p role="status" className="visually-hidden">
        <Trans>Loading your achievements</Trans>
      </p>
      <div aria-hidden="true">
        <Skeleton width={300} height={28} />
        <div className={styles.earned}>
          {Array.from({ length: 3 }, (_, index) => (
            <div key={index} className={styles.achievement}>
              <Skeleton className={styles.cubeShape} />
              <div>
                <Skeleton width={140} height={24} />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
