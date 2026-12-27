import { t } from '@lingui/core/macro';

import { useAuthStore } from '@/features/identity';
import { StarCount } from '@/features/progression';
import { useTimeDecimals } from '@/features/settings';
import { formatTime } from '@/features/solving';
import { cx } from '@/shared/lib/cx';
import { Skeleton } from '@/shared/ui';

import type { Board } from '../api/leaderboardApi';
import type { ListedPerson } from '../lib/rankFriends';
import { PersonName } from './PersonName';
import styles from './Places.module.css';

interface PlacesProps {
  board: Board;
  /** Undefined while they load. */
  people: ListedPerson[] | undefined;
  /** What is said while they load. */
  loadingLabel: string;
  className?: string;
}

/** Users with their best result, one below the other. */
export function Places({ board, people, loadingLabel, className }: PlacesProps) {
  const decimals = useTimeDecimals();
  const username = useAuthStore((state) => state.user?.username);
  if (!people) {
    return (
      <>
        <p role="status" className="visually-hidden">
          {loadingLabel}
        </p>
        <div aria-hidden="true" className={cx(styles.places, className)}>
          {Array.from({ length: 8 }, (_, index) => (
            <div key={index} className={styles.place}>
              <Skeleton width={20} />
              <Skeleton width={180} height={20} />
              <Skeleton width={60} />
            </div>
          ))}
        </div>
      </>
    );
  }
  return (
    // The places are read out as they are, also when two share one.
    <ul className={cx(styles.places, className)}>
      {people.map(({ place, value, person }) => {
        const isYou = person.username === username;
        return (
          <li key={person.username} className={cx(styles.place, isYou && styles.you)}>
            <span className={styles.number}>{place}</span>
            <PersonName person={person} isYou={isYou} />
            {value === null ? (
              <span className={styles.missing}>{board === 'STARS' ? t`No star` : t`No time`}</span>
            ) : board === 'STARS' ? (
              <StarCount stars={value} className={styles.value} />
            ) : (
              <span className={styles.value}>{formatTime(value, decimals)}</span>
            )}
          </li>
        );
      })}
    </ul>
  );
}
