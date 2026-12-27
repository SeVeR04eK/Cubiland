import { ph, t } from '@lingui/core/macro';
import { Plural, Trans } from '@lingui/react/macro';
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
  ACHIEVEMENT: t`Achievement`,
  CHALLENGE: t`Weekly challenge`,
  LESSON: t`Lesson finished`,
  PURCHASE: t`Bought in the shop`,
};

/** By the kind of the challenge. */
const CHALLENGES: Record<string, string> = {
  SOLVES: t`Many solves`,
  SOLVE_DAYS: t`Solves on many days`,
  ALGORITHMS: t`Many timed algorithms`,
  CASES: t`Many different cases`,
  DRILLS: t`Many drills`,
};

/** The coins of the user, and where every one of them came from and went. */
export function CoinsPage() {
  usePageTitle(t`Coins`);
  const query = useQuery(coinsQuery());
  const failure = loadFailure([query]);

  if (failure.hasFailed) {
    return (
      <div data-ground="sheet" className={styles.sheet}>
        <h2 className={styles.heading}>
          <Trans>Your coins did not load</Trans>
        </h2>
        <p role="alert" className={styles.text}>
          <Trans>
            They are safe. Check your connection, then{' '}
            <LinkButton disabled={failure.isRetrying} onClick={failure.retry}>
              {failure.isRetrying ? t`loading again` : t`load them again`}
            </LinkButton>
            .
          </Trans>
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
              <Plural
                value={query.data.coins}
                one={
                  <Trans>
                    <span className={styles.number}>#</span> coin
                  </Trans>
                }
                other={
                  <Trans>
                    <span className={styles.number}>#</span> coins
                  </Trans>
                }
              />
            </p>
          ) : (
            <div className={styles.coins}>
              <span role="status" className="visually-hidden">
                <Trans>Loading your coins</Trans>
              </span>
              <Skeleton className={styles.numberShape} />
            </div>
          )}
          <p className={styles.lead}>
            <Trans>
              Coins buy looks for your timer and your cube. They never make a solve faster.
            </Trans>
          </p>
        </div>
        <ButtonLink to="/shop">
          <Trans>Open the shop</Trans>
        </ButtonLink>
      </div>
      <div data-ground="sheet" className={styles.sheet}>
        <h2 className={styles.heading}>
          <Trans>Everything earned and spent</Trans>
        </h2>
        {query.data?.items.length === 0 && (
          <p className={styles.text}>
            <Trans>
              Nothing yet. Every finished lesson brings 20 coins, and your first solve does too.
            </Trans>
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
    if (source === 'LESSON') return lessons.get(reference) ?? t`Lesson`;
    if (source === 'PURCHASE') return isItem(reference) ? shortName(reference) : t`Item`;
    if (source === 'CHALLENGE') {
      // The week stands before the kind.
      return CHALLENGES[reference.split(' ')[1] ?? ''] ?? t`Challenge`;
    }
    return achievementName(reference) ?? t`Achievement`;
  };
  return (
    <ul className={styles.changes}>
      {changes.map((change) => (
        <li key={`${change.source} ${change.reference}`} className={styles.change}>
          <span className={styles.name}>{nameOf(change)}</span>
          <span className={styles.source}>{SOURCES[change.source]}</span>
          <time dateTime={change.happened_at} className={styles.day}>
            {isToday(change.happened_at)
              ? t`Today, ${ph({ time: formatClock(change.happened_at) })}`
              : formatLongDay(change.happened_at)}
          </time>
          <span className={cx(styles.amount, change.amount > 0 && styles.earned)}>
            {change.amount > 0 ? '+' : '−'}
            {Math.abs(change.amount)}
          </span>
          <span className={styles.balance}>
            <Trans>balance {change.balance}</Trans>
          </span>
        </li>
      ))}
    </ul>
  );
}
