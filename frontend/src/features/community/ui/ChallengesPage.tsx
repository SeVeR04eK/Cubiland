import { plural, t } from '@lingui/core/macro';
import { Trans } from '@lingui/react/macro';
import { useQuery } from '@tanstack/react-query';
import { Check } from 'lucide-react';

import { useAuthStore } from '@/features/identity';
import { CoinIcon } from '@/features/shop';
import { useFeature } from '@/services/features';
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
  usePageTitle(t`Weekly challenges`);
  const signedIn = useAuthStore((state) => state.status === 'authenticated');
  const own = useQuery({ ...ownChallengesQuery(), enabled: signedIn });
  const everyones = useQuery({ ...challengesQuery(), enabled: !signedIn });
  const week = signedIn ? own.data : everyones.data;
  const hasPremium = useFeature('premium');
  const completed = own.data?.completed_count ?? 0;
  const hasLocked = own.data?.items.some(({ is_locked }) => is_locked);
  const { hasFailed, isRetrying, retry } = loadFailure([signedIn ? own : everyones]);

  if (hasFailed) {
    return (
      <MatPage
        cube="stuck"
        title={t`The challenges did not load`}
        text={t`What you have done is safe. Check your connection, then load them again.`}
        actions={
          <Button loading={isRetrying} loadingLabel={t`Loading`} onClick={retry}>
            <Trans>Load them again</Trans>
          </Button>
        }
      />
    );
  }

  return (
    <div data-ground="sheet" className={styles.sheet}>
      <h1 className={styles.title}>
        <Trans>Challenges of the week</Trans>
      </h1>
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
          <Trans>The same three for everyone.</Trans>{' '}
          {week &&
            t`New ones come on ${formatLongDay(week.ends_at)} at ${formatClock(week.ends_at)}.`}
        </p>
        {signedIn ? (
          <p>
            {hasLocked && t`The first one is free.`}{' '}
            <Trans>
              Each one brings 20 coins for the <TextLink to="/shop">shop</TextLink>.
            </Trans>{' '}
            {completed > 0 &&
              plural(completed, {
                one: 'You have completed # challenge so far.',
                other: 'You have completed # challenges so far.',
              })}
          </p>
        ) : (
          <p>
            <Trans>
              <TextLink to="/register">Create an account</TextLink> to take part. Each one brings 20
              coins for the shop.
            </Trans>
            {hasPremium && (
              <>
                {' '}
                <Trans>
                  The first one is free, and the others are part of{' '}
                  <TextLink to="/premium">Premium</TextLink>.
                </Trans>
              </>
            )}
          </p>
        )}
        <p className={styles.note}>
          <Trans>Days and weeks begin at midnight in UTC.</Trans>
        </p>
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
        <span className="visually-hidden">
          <Trans>Brings</Trans>
        </span>{' '}
        20{' '}
        <span className="visually-hidden">
          <Trans>coins</Trans>
        </span>
      </p>
    </li>
  );
}

function Progress({ challenge }: { challenge: OwnChallenge }) {
  const { target, current, completed_at, is_locked } = challenge;
  if (is_locked) {
    return (
      <p className={styles.locked}>
        <Trans>
          Part of <TextLink to="/premium">Premium</TextLink>
        </Trans>
      </p>
    );
  }
  if (completed_at) {
    return (
      <p className={styles.completed}>
        <Check aria-hidden="true" size={20} />
        <Trans>Done on {formatLongDay(completed_at)}</Trans>
      </p>
    );
  }
  return (
    <div className={styles.progress}>
      <p>
        <Trans>
          {current} of {target}
        </Trans>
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
        <Trans>Loading the challenges</Trans>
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
