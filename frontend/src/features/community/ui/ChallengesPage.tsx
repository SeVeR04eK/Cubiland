import { useQuery } from '@tanstack/react-query';
import { Check } from 'lucide-react';

import { useAuthStore } from '@/features/identity';
import { CoinIcon } from '@/features/shop';
import { useFeature } from '@/services/features';
import { countOf } from '@/shared/lib/countOf';
import { formatClock, formatLongDay } from '@/shared/lib/formatDate';
import { loadFailure } from '@/shared/lib/loadFailure';
import { usePageTitle } from '@/shared/lib/usePageTitle';
import { Button, MatPage, Skeleton, TextLink } from '@/shared/ui';

import {
  type Challenge,
  challengesQuery,
  type OwnChallenge,
  ownChallengesQuery,
} from '../api/challengesApi';
import { CHALLENGES } from '../lib/challenges';
import styles from './ChallengesPage.module.css';

/** The tasks of this week, and how far the user has come with them. */
export function ChallengesPage() {
  usePageTitle('Weekly challenges');
  const signedIn = useAuthStore((state) => state.status === 'authenticated');
  const own = useQuery({ ...ownChallengesQuery(), enabled: signedIn });
  const everyones = useQuery({ ...challengesQuery(), enabled: !signedIn });
  const week = signedIn ? own.data : everyones.data;
  const hasPremium = useFeature('premium');
  const hasLocked = own.data?.items.some(({ is_locked }) => is_locked);
  const { hasFailed, isRetrying, retry } = loadFailure([signedIn ? own : everyones]);

  if (hasFailed) {
    return (
      <MatPage
        cube="stuck"
        title="The challenges did not load"
        text="What you have done is safe. Check your connection, then load them again."
        actions={
          <Button loading={isRetrying} loadingLabel="Loading" onClick={retry}>
            Load them again
          </Button>
        }
      />
    );
  }

  return (
    <div data-ground="sheet" className={styles.sheet}>
      <h1 className={styles.title}>Challenges of the week</h1>
      {week ? (
        <ul className={styles.challenges}>
          {week.items.map((challenge) => (
            <Row key={challenge.kind} challenge={challenge} />
          ))}
        </ul>
      ) : (
        <Loading />
      )}
      <div className={styles.about}>
        <p>
          The same three for everyone.
          {week &&
            ` New ones come on ${formatLongDay(week.ends_at)} at ${formatClock(week.ends_at)}.`}
        </p>
        {signedIn ? (
          <p>
            {hasLocked && 'The first one is free. '}
            Each one brings 20 coins for the <TextLink to="/shop">shop</TextLink>.
            {own.data &&
              own.data.completed_count > 0 &&
              ` You have completed ${countOf(own.data.completed_count, 'challenge')} so far.`}
          </p>
        ) : (
          <p>
            <TextLink to="/register">Create an account</TextLink> to take part. Each one brings 20
            coins for the shop.
            {hasPremium && (
              <>
                {' '}
                The first one is free, and the others are part of{' '}
                <TextLink to="/premium">Premium</TextLink>.
              </>
            )}
          </p>
        )}
        <p className={styles.note}>Days and weeks begin at midnight in UTC.</p>
      </div>
    </div>
  );
}

function Row({ challenge }: { challenge: Challenge | OwnChallenge }) {
  const { task, about, to } = CHALLENGES[challenge.kind];
  return (
    <li className={styles.challenge}>
      <div>
        <h2 className={styles.task}>
          <TextLink to={to}>{task(challenge.target)}</TextLink>
        </h2>
        <p className={styles.how}>{about}</p>
      </div>
      {'current' in challenge && <Progress challenge={challenge} />}
      <p className={styles.coins}>
        <CoinIcon />
        <span className="visually-hidden">Brings</span> 20{' '}
        <span className="visually-hidden">coins</span>
      </p>
    </li>
  );
}

function Progress({ challenge }: { challenge: OwnChallenge }) {
  const { target, current, completed_at, is_locked } = challenge;
  if (is_locked) {
    return (
      <p className={styles.locked}>
        Part of <TextLink to="/premium">Premium</TextLink>
      </p>
    );
  }
  if (completed_at) {
    return (
      <p className={styles.completed}>
        <Check aria-hidden="true" size={20} />
        Done on {formatLongDay(completed_at)}
      </p>
    );
  }
  return (
    <div className={styles.progress}>
      <p>
        {current} of {target}
      </p>
      <div aria-hidden="true" className={styles.bar}>
        <div
          className={styles.done}
          style={{ width: `${Math.min(100, (100 * current) / target)}%` }}
        />
      </div>
    </div>
  );
}

function Loading() {
  return (
    <div className={styles.challenges}>
      <p role="status" className="visually-hidden">
        Loading the challenges
      </p>
      {Array.from({ length: 3 }, (_, index) => (
        <div key={index} aria-hidden="true" className={styles.challenge}>
          <div>
            <Skeleton width={180} height={24} />
          </div>
        </div>
      ))}
    </div>
  );
}
