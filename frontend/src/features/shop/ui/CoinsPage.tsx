import { useQuery } from '@tanstack/react-query';

import { useCourseList } from '@/features/learning';
import { achievementName } from '@/features/progression';
import { cx } from '@/shared/lib/cx';
import { formatClock, formatLongDay, isToday } from '@/shared/lib/formatDate';
import { loadFailure } from '@/shared/lib/loadFailure';
import { usePageTitle } from '@/shared/lib/usePageTitle';
import { ButtonLink, LinkButton, Skeleton } from '@/shared/ui';

import { type CoinChange, coinsQuery } from '../api/shopApi';
import { isItem, shortName } from '../lib/items';
import styles from './CoinsPage.module.css';

const SOURCES: Record<CoinChange['source'], string> = {
  ACHIEVEMENT: 'Achievement',
  CHALLENGE: 'Weekly challenge',
  LESSON: 'Lesson finished',
  PURCHASE: 'Bought in the shop',
};

/** By the kind of the challenge. */
const CHALLENGES: Record<string, string> = {
  SOLVES: 'Many solves',
  SOLVE_DAYS: 'Solves on many days',
  ALGORITHMS: 'Many timed algorithms',
  CASES: 'Many different cases',
  DRILLS: 'Many drills',
};

/** The coins of the user, and where every one of them came from and went. */
export function CoinsPage() {
  usePageTitle('Coins');
  const query = useQuery(coinsQuery());
  const failure = loadFailure([query]);

  if (failure.hasFailed) {
    return (
      <div data-ground="sheet" className={styles.sheet}>
        <h2 className={styles.heading}>Your coins did not load</h2>
        <p role="alert" className={styles.text}>
          They are safe. Check your connection, then{' '}
          <LinkButton disabled={failure.isRetrying} onClick={failure.retry}>
            {failure.isRetrying ? 'loading again' : 'load them again'}
          </LinkButton>
          .
        </p>
      </div>
    );
  }

  return (
    <>
      <div data-ground="mat" className={styles.mat}>
        <div>
          {query.data ? (
            <p className={styles.coins}>
              <span className={styles.number}>{query.data.coins.toLocaleString('en-GB')}</span>{' '}
              {query.data.coins === 1 ? 'coin' : 'coins'}
            </p>
          ) : (
            <div className={styles.coins}>
              <span role="status" className="visually-hidden">
                Loading your coins
              </span>
              <Skeleton className={styles.numberShape} />
            </div>
          )}
          <p className={styles.lead}>
            Coins buy looks for your timer and your cube. They never make a solve faster.
          </p>
        </div>
        <ButtonLink to="/shop">Open the shop</ButtonLink>
      </div>
      <div data-ground="sheet" className={styles.sheet}>
        <h2 className={styles.heading}>Everything earned and spent</h2>
        {query.data?.items.length === 0 && (
          <p className={styles.text}>
            Nothing yet. Every finished lesson brings 20 coins, and your first solve does too.
          </p>
        )}
        {query.data && query.data.items.length > 0 && <Changes changes={query.data.items} />}
      </div>
    </>
  );
}

function Changes({ changes }: { changes: CoinChange[] }) {
  const { entries } = useCourseList();
  const lessons = new Map(
    entries?.flatMap((entry) => entry.lessons.map(({ id, title }) => [id, title] as const)),
  );
  const nameOf = ({ source, reference }: CoinChange) => {
    if (source === 'LESSON') return lessons.get(reference) ?? 'Lesson';
    if (source === 'PURCHASE') return isItem(reference) ? shortName(reference) : 'Item';
    if (source === 'CHALLENGE') {
      // The week stands before the kind.
      return CHALLENGES[reference.split(' ')[1] ?? ''] ?? 'Challenge';
    }
    return achievementName(reference) ?? 'Achievement';
  };
  return (
    <ul className={styles.changes}>
      {changes.map((change) => (
        <li key={`${change.source} ${change.reference}`} className={styles.change}>
          <span className={styles.name}>{nameOf(change)}</span>
          <span className={styles.source}>{SOURCES[change.source]}</span>
          <time dateTime={change.happened_at} className={styles.day}>
            {isToday(change.happened_at)
              ? `Today, ${formatClock(change.happened_at)}`
              : formatLongDay(change.happened_at)}
          </time>
          <span className={cx(styles.amount, change.amount > 0 && styles.earned)}>
            {change.amount > 0 ? '+' : '−'}
            {Math.abs(change.amount)}
          </span>
          <span className={styles.balance}>balance {change.balance}</span>
        </li>
      ))}
    </ul>
  );
}
