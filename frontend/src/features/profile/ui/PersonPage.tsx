import { useQuery } from '@tanstack/react-query';
import { type ReactNode, useState } from 'react';
import { useParams } from 'react-router';

import { FriendshipStatus, ReportDialog } from '@/features/community';
import { type CurrentUser, pictureOf, useAuthStore } from '@/features/identity';
import { EarnedPatterns } from '@/features/progression';
import { useTimeDecimals } from '@/features/settings';
import { formatTime, METRICS } from '@/features/solving';
import { ApiError } from '@/services/api';
import { countOf } from '@/shared/lib/countOf';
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
  usePageTitle(person.data?.display_name ?? 'Profile');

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
        title="There is no such profile"
        text="Nobody has this name, or they keep their profile to themself."
        actions={<ButtonLink to="/">Go to the overview</ButtonLink>}
      />
    );
  }
  const { hasFailed, isRetrying, retry } = loadFailure([query]);
  if (hasFailed) {
    return (
      <MatPage
        cube="stuck"
        title="The profile did not load"
        text="Check your connection, then load it again."
        actions={
          <Button loading={isRetrying} loadingLabel="Loading" onClick={retry}>
            Load it again
          </Button>
        }
      />
    );
  }
  return (
    <main data-ground="mat" className={styles.loading}>
      <p role="status" className="visually-hidden">
        Loading the profile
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
            <dt>Cubing since</dt>
            <dd>{formatFullDay(person.created_at)}</dd>
          </div>
          <div>
            <dt>Solves</dt>
            <dd>{person.solve_count.toLocaleString('en-GB')}</dd>
          </div>
          <div>
            <dt>Level</dt>
            <dd>
              {person.level}, with {countOf(person.stars, 'star')}
            </dd>
          </div>
        </dl>
        {children}
      </ProfileMat>
      <div data-ground="sheet" className={accountStyles.sheet}>
        {seenBy === 'friends' && (
          <p className={styles.notice}>
            Only you and your friends see this page. You can change that on your{' '}
            <TextLink to="/account">account page</TextLink>.
          </p>
        )}
        {seenBy === 'nobody' && (
          <p className={styles.notice}>
            Only you see this page, because an administrator has hidden it. Your{' '}
            <TextLink to="/account">account page</TextLink> says what you can do.
          </p>
        )}
        <section aria-labelledby="best-times">
          <h2 id="best-times" className={accountStyles.heading}>
            Best times
          </h2>
          {times.length === 0 ? (
            <p className={styles.empty}>No time yet.</p>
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
            Patterns
          </h2>
          {person.achievements.length === 0 ? (
            <p className={styles.empty}>No pattern yet. Every achievement brings one.</p>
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
        Report this profile
      </LinkButton>
      <ReportDialog
        title={`Report ${person.display_name}`}
        description={
          <>
            Only administrators read this. They can hide a profile that breaks the{' '}
            <TextLink to="/rules">community rules</TextLink>.
          </>
        }
        question="What is wrong with the profile?"
        thanks="An administrator will look at the profile."
        send={(text) => reportPerson(person.username, text)}
        open={isOpen}
        onClose={() => setIsOpen(false)}
      />
    </>
  );
}
