import { formatNumber } from '@/shared/i18n';
import { plural, t } from '@lingui/core/macro';
import { Trans } from '@lingui/react/macro';
import { useQuery } from '@tanstack/react-query';
import { type ReactNode, useState } from 'react';
import { useParams } from 'react-router';

import { FriendshipStatus, ReportDialog } from '@/features/community';
import { type CurrentUser, pictureOf, useAuthStore } from '@/features/identity';
import { EarnedPatterns } from '@/features/progression';
import { useTimeDecimals } from '@/features/settings';
import { formatTime, METRICS } from '@/features/solving';
import { ApiError } from '@/services/api';
import { formatFullDay } from '@/shared/lib/formatDate';
import { loadFailure } from '@/shared/lib/loadFailure';
import { usePageTitle } from '@/shared/lib/usePageTitle';
import { Button, ButtonLink, LinkButton, MatPage, TextLink } from '@/shared/ui';

import {
  ownPublicProfileQuery,
  personQuery,
  type PublicProfile,
  reportPerson,
} from '../api/peopleApi';
import accountStyles from './AccountPage.module.css';
import styles from './PersonPage.module.css';
import { ProfileMat } from './ProfileMat';

/** What a user shows to others. They see it themself, also while nobody else does. */
export function PersonPage() {
  const { username = '' } = useParams();
  const user = useAuthStore((state) => state.user);
  const isOwn = user?.username.toLowerCase() === username.toLowerCase();
  const person = useQuery(isOwn ? ownPublicProfileQuery() : personQuery(username));
  usePageTitle(person.data?.display_name ?? t`Profile`);

  return (
    <>
      {/* Being seen here is not being found by search engines. */}
      <meta name="robots" content="noindex" />
      {person.data && !isMissing(person.error) ? (
        <Person person={person.data} seenBy={isOwn ? audienceOf(user) : 'everyone'}>
          {user && !isOwn && (
            <>
              <FriendshipStatus person={person.data} />
              <Report person={person.data} />
            </>
          )}
        </Person>
      ) : (
        <NoPerson query={person} />
      )}
    </>
  );
}

/** Who else sees the user's own profile. */
function audienceOf(user: CurrentUser) {
  if (user.is_hidden) return 'nobody';
  return user.is_public ? 'everyone' : 'friends';
}

/** A friend's private profile is gone when the friendship ends, although it was loaded. */
const isMissing = (error: Error | null) => error instanceof ApiError && error.status === 404;

function NoPerson({ query }: { query: Parameters<typeof loadFailure>[0][number] }) {
  if (isMissing(query.error)) {
    return (
      <MatPage
        cube="lostCorner"
        title={t`There is no such profile`}
        text={t`Nobody has this name, or they keep their profile to themself.`}
        actions={
          <ButtonLink to="/">
            <Trans>Go to the overview</Trans>
          </ButtonLink>
        }
      />
    );
  }
  const { hasFailed, isRetrying, retry } = loadFailure([query]);
  if (hasFailed) {
    return (
      <MatPage
        cube="stuck"
        title={t`The profile did not load`}
        text={t`Check your connection, then load it again.`}
        actions={
          <Button loading={isRetrying} loadingLabel={t`Loading`} onClick={retry}>
            <Trans>Load it again</Trans>
          </Button>
        }
      />
    );
  }
  return (
    <main data-ground="mat" className={styles.loading}>
      <p role="status" className="visually-hidden">
        <Trans>Loading the profile</Trans>
      </p>
    </main>
  );
}

interface PersonProps {
  person: PublicProfile;
  /** Said to the user themself. */
  seenBy: ReturnType<typeof audienceOf>;
  children: ReactNode;
}

function Person({ person, seenBy, children }: PersonProps) {
  const decimals = useTimeDecimals();
  const times = METRICS.flatMap(({ metric, label }) => {
    const best = person.best_times.find((item) => item.metric === metric);
    return best ? [{ metric, label, time: formatTime(best.time_ms, decimals) }] : [];
  });
  return (
    <main className={accountStyles.page}>
      <ProfileMat name={person.display_name} picture={pictureOf(person)} username={person.username}>
        {person.bio && <p className={accountStyles.bio}>{person.bio}</p>}
        <dl className={styles.facts}>
          <div>
            <dt>
              <Trans>Cubing since</Trans>
            </dt>
            <dd>{formatFullDay(person.created_at)}</dd>
          </div>
          <div>
            <dt>
              <Trans>Solves</Trans>
            </dt>
            <dd>{formatNumber(person.solve_count)}</dd>
          </div>
          <div>
            <dt>
              <Trans>Level</Trans>
            </dt>
            <dd>
              {plural(person.stars, {
                one: `${person.level}, with # star`,
                other: `${person.level}, with # stars`,
              })}
            </dd>
          </div>
        </dl>
        {children}
      </ProfileMat>
      <div data-ground="sheet" className={accountStyles.sheet}>
        {seenBy === 'friends' && (
          <p className={styles.notice}>
            <Trans>
              Only you and your friends see this page. You can change that on your{' '}
              <TextLink to="/account">account page</TextLink>.
            </Trans>
          </p>
        )}
        {seenBy === 'nobody' && (
          <p className={styles.notice}>
            <Trans>
              Only you see this page, because an administrator has hidden it. Your{' '}
              <TextLink to="/account">account page</TextLink> says what you can do.
            </Trans>
          </p>
        )}
        <section aria-labelledby="best-times">
          <h2 id="best-times" className={accountStyles.heading}>
            <Trans>Best times</Trans>
          </h2>
          {times.length === 0 ? (
            <p className={styles.empty}>
              <Trans>No time yet.</Trans>
            </p>
          ) : (
            <dl className={styles.times}>
              {times.map(({ metric, label, time }) => (
                <div key={metric} className={styles.time}>
                  <dt>{label}</dt>
                  <dd>{time}</dd>
                </div>
              ))}
            </dl>
          )}
        </section>
        <section aria-labelledby="patterns">
          <h2 id="patterns" className={accountStyles.heading}>
            <Trans>Patterns</Trans>
          </h2>
          {person.achievements.length === 0 ? (
            <p className={styles.empty}>
              <Trans>No pattern yet. Every achievement brings one.</Trans>
            </p>
          ) : (
            <EarnedPatterns items={person.achievements} />
          )}
        </section>
      </div>
    </main>
  );
}

function Report({ person }: { person: PublicProfile }) {
  const [isOpen, setIsOpen] = useState(false);
  return (
    <>
      <LinkButton className={styles.report} onClick={() => setIsOpen(true)}>
        <Trans>Report this profile</Trans>
      </LinkButton>
      <ReportDialog
        title={t`Report ${person.display_name}`}
        description={
          <>
            <Trans>
              Only administrators read this. They can hide a profile that breaks the{' '}
              <TextLink to="/rules">community rules</TextLink>.
            </Trans>
          </>
        }
        question={t`What is wrong with the profile?`}
        thanks={t`An administrator will look at the profile.`}
        send={(text) => reportPerson(person.username, text)}
        open={isOpen}
        onClose={() => setIsOpen(false)}
      />
    </>
  );
}
