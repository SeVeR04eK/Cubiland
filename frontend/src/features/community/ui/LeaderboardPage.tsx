import { useQuery } from '@tanstack/react-query';

import { useAuthStore } from '@/features/identity';
import { StarCount } from '@/features/progression';
import { useTimeDecimals } from '@/features/settings';
import { formatTime } from '@/features/solving';
import { countOf } from '@/shared/lib/countOf';
import { cx } from '@/shared/lib/cx';
import { loadFailure } from '@/shared/lib/loadFailure';
import { useAddressState } from '@/shared/lib/useAddressState';
import { usePageTitle } from '@/shared/lib/usePageTitle';
import { Button, Filter, MatPage, Skeleton, TextLink } from '@/shared/ui';

import {
  type Board,
  leaderboardQuery,
  ownPlaceQuery,
  type RankedPerson,
} from '../api/leaderboardApi';
import { ordinal } from '../lib/ordinal';
import styles from './LeaderboardPage.module.css';
import { PersonName } from './PersonName';

const BOARDS: { board: Board; label: string; missing: string }[] = [
  { board: 'SINGLE', label: 'Single', missing: 'Save a solve to get a place.' },
  { board: 'AO5', label: 'Ao5', missing: 'Save 5 solves in one session to get a place.' },
  { board: 'AO12', label: 'Ao12', missing: 'Save 12 solves in one session to get a place.' },
  { board: 'AO100', label: 'Ao100', missing: 'Save 100 solves in one session to get a place.' },
  { board: 'STARS', label: 'Stars', missing: 'Your first achievement brings you a place.' },
];

/** Who is the fastest, and who has the most stars, of all with a public profile. */
export function LeaderboardPage() {
  usePageTitle('Leaderboards');
  const signedIn = useAuthStore((state) => state.status === 'authenticated');
  const [name, setName] = useAddressState('board');
  const current = BOARDS.find(({ board }) => board.toLowerCase() === name) ?? BOARDS[0]!;
  const own = useQuery({ ...ownPlaceQuery(current.board), enabled: signedIn });
  // After the user's own place, which their latest solves can have changed.
  const ranked = useQuery({
    ...leaderboardQuery(current.board),
    enabled: !signedIn || !own.isPending,
  });
  const { hasFailed, isRetrying, retry } = loadFailure(signedIn ? [own, ranked] : [ranked]);

  return (
    <main className={styles.page}>
      <div data-ground="mat" className={styles.head}>
        <h1 className={styles.title}>Leaderboards</h1>
        <div role="group" aria-label="Ranked by" className={styles.boards}>
          {BOARDS.map(({ board, label }) => (
            <Filter
              key={board}
              selected={board === current.board}
              onSelect={() => setName(board === 'SINGLE' ? '' : board.toLowerCase())}
            >
              {label}
            </Filter>
          ))}
        </div>
      </div>
      {hasFailed ? (
        <MatPage
          cube="stuck"
          title="The leaderboard did not load"
          text="Check your connection, then load it again."
          actions={
            <Button loading={isRetrying} loadingLabel="Loading" onClick={retry}>
              Load it again
            </Button>
          }
        />
      ) : (
        <div data-ground="sheet" className={styles.sheet}>
          <p className={styles.own}>
            {signedIn ? (
              own.data && (
                <OwnPlace own={own.data} board={current.board} missing={current.missing} />
              )
            ) : (
              <>
                Do you want a place here? <TextLink to="/register">Create an account</TextLink> and
                make your profile public.
              </>
            )}
          </p>
          <Places board={current.board} ranked={ranked.data} />
          <p className={styles.note}>
            Everyone with a public profile is ranked, by what they have saved themselves. Nobody
            checks the times, but those under 2.50 seconds do not count. The places are renewed
            every hour.
          </p>
        </div>
      )}
    </main>
  );
}

interface OwnPlaceProps {
  own: { is_visible: boolean; place: number | null; value: number | null };
  board: Board;
  missing: string;
}

function OwnPlace({ own, board, missing }: OwnPlaceProps) {
  const decimals = useTimeDecimals();
  if (!own.is_visible) {
    return (
      <>
        You are not ranked, because others do not see your profile. You can change that on your{' '}
        <TextLink to="/account">account page</TextLink>.
      </>
    );
  }
  if (own.place === null || own.value === null) return missing;
  const value = board === 'STARS' ? countOf(own.value, 'star') : formatTime(own.value, decimals);
  return (
    <>
      You are <strong>{ordinal(own.place)}</strong> with {value}.
    </>
  );
}

function Places({ board, ranked }: { board: Board; ranked: RankedPerson[] | undefined }) {
  const decimals = useTimeDecimals();
  const username = useAuthStore((state) => state.user?.username);
  if (!ranked) {
    return (
      <>
        <p role="status" className="visually-hidden">
          Loading the leaderboard
        </p>
        <div aria-hidden="true" className={styles.places}>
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
  if (ranked.length === 0) {
    return <p className={styles.empty}>Nobody has a place here yet.</p>;
  }
  return (
    // The places are read out as they are, also when two share one.
    <ul className={styles.places}>
      {ranked.map(({ place, value, person }) => {
        const isYou = person.username === username;
        return (
          <li key={person.username} className={cx(styles.place, isYou && styles.you)}>
            <span className={styles.number}>{place}</span>
            <PersonName person={person} isYou={isYou} />
            {board === 'STARS' ? (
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
