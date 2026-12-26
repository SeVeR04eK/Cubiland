import { useQuery } from '@tanstack/react-query';

import { countOf } from '@/shared/lib/countOf';
import { cx } from '@/shared/lib/cx';
import { formatLongDay, isToday } from '@/shared/lib/formatDate';
import { loadFailure } from '@/shared/lib/loadFailure';
import { usePageTitle } from '@/shared/lib/usePageTitle';
import { Skeleton, StickerFace } from '@/shared/ui';

import { achievementsQuery } from '../api/achievementsApi';
import { ACHIEVEMENTS, earnedOf } from '../lib/achievements';
import { faceOf, nextSticker, starsText } from '../lib/levels';
import { LevelNet } from './LevelNet';
import { NotLoaded } from './NotLoaded';
import { StarCount } from './StarCount';
import styles from './StarsPage.module.css';

/** The level of the user as a cube that fills up, and where their stars are from. */
export function StarsPage() {
  usePageTitle('Stars and level');
  const query = useQuery(achievementsQuery());
  const failure = loadFailure([query]);
  if (failure.hasFailed) {
    return <NotLoaded isRetrying={failure.isRetrying} onRetry={failure.retry} />;
  }
  if (!query.data) return <StarsLoading />;

  const { stars, level: number, levels, items } = query.data;
  const level = levels[number - 1]!;
  const earned = earnedOf(items).reverse();
  return (
    <>
      <div data-ground="mat" className={styles.mat}>
        <LevelNet {...query.data} className={styles.net} />
        <div>
          <h2 className={styles.level}>
            Level {number}, the {faceOf(level).name} face
          </h2>
          <p className={styles.lead}>
            {starsText(stars)} {nextSticker(query.data)}
          </p>
          <p className={styles.note}>
            Six levels, six faces. Fill them all and your cube is complete.
          </p>
        </div>
      </div>
      <div data-ground="sheet" className={styles.sheet}>
        <section aria-labelledby="stars">
          <h2 id="stars" className={styles.title}>
            {stars === 0 ? 'Your stars' : `Your ${countOf(stars, 'star')}`}
          </h2>
          {earned.length > 0 && (
            <ul className={styles.rows}>
              {earned.map((item) => (
                <li key={item.achievement} className={cx(styles.row, styles.star)}>
                  <span className={styles.name}>{ACHIEVEMENTS[item.achievement].name}</span>
                  <time dateTime={item.earned_at} className={styles.quiet}>
                    {isToday(item.earned_at) ? 'Today' : formatLongDay(item.earned_at)}
                  </time>
                  <StarCount stars={item.stars} className={styles.count} />
                </li>
              ))}
            </ul>
          )}
          <p className={styles.about}>
            {earned.length === 0
              ? 'Each achievement brings stars. They cannot be spent; the shop uses coins.'
              : 'Stars show what you have done. They cannot be spent; the shop uses coins.'}
          </p>
        </section>
        <section aria-labelledby="levels">
          <h2 id="levels" className={styles.title}>
            The six levels
          </h2>
          <ol className={styles.rows}>
            {levels.map((item) => {
              const { name, color } = faceOf(item);
              const isHere = item === level;
              return (
                <li
                  key={item.level}
                  aria-current={isHere || undefined}
                  className={cx(styles.row, isHere && styles.here)}
                >
                  <StickerFace body size={32} colors={Array<string>(9).fill(color)} />
                  <span className={styles.name}>
                    Level {item.level}, {name}
                  </span>
                  <span className={styles.quiet}>
                    {isHere
                      ? 'you are here'
                      : item.level < number
                        ? 'complete'
                        : `from ${item.starts_at} stars`}
                  </span>
                </li>
              );
            })}
          </ol>
        </section>
      </div>
    </>
  );
}

function StarsLoading() {
  return (
    <div data-ground="mat" className={cx(styles.mat, styles.loading)}>
      <p role="status" className="visually-hidden">
        Loading your stars
      </p>
      <Skeleton className={styles.netShape} />
      <div aria-hidden="true">
        <Skeleton width="80%" height={48} />
      </div>
    </div>
  );
}
