import { t } from '@lingui/core/macro';
import { Trans } from '@lingui/react/macro';
import { useQuery } from '@tanstack/react-query';

import { loadFailure } from '@/shared/lib/loadFailure';
import { usePageTitle } from '@/shared/lib/usePageTitle';
import { Button, LinkButton, MatPage, toast } from '@/shared/ui';

import {
  addFriend,
  type FriendOverview,
  friendsQuery,
  removeFriend,
  renewFriendLink,
} from '../api/friendApi';
import type { Person } from '../api/leaderboardApi';
import { rankFriends } from '../lib/rankFriends';
import { useBoard } from '../model/useBoard';
import { useFriendChange } from '../model/useFriendChange';
import { BoardChoice } from './BoardChoice';
import styles from './FriendsPage.module.css';
import { PersonName } from './PersonName';
import { Places } from './Places';

/** How the user stands among their friends, and how to get more of them. */
export function FriendsPage() {
  usePageTitle(t`Friends`);
  const [current, setBoard] = useBoard();
  const overview = useQuery(friendsQuery());
  const { hasFailed, isRetrying, retry } = loadFailure([overview]);

  if (hasFailed) {
    return (
      <MatPage
        cube="stuck"
        title={t`Your friends did not load`}
        text={t`Check your connection, then load them again.`}
        actions={
          <Button loading={isRetrying} loadingLabel={t`Loading`} onClick={retry}>
            <Trans>Load them again</Trans>
          </Button>
        }
      />
    );
  }

  const { user, friends, requests = [], asked = [], link_code } = overview.data ?? {};
  return (
    <div data-ground="sheet" className={styles.sheet}>
      <h1 className={styles.title}>
        <Trans>Friends</Trans>
      </h1>
      {requests.length > 0 && <Requests people={requests} />}
      {friends?.length === 0 ? (
        <p className={styles.empty}>
          <Trans>
            You have no friends here yet. Send your link to someone who cubes with you, or add
            people on their profiles. You then see here who is faster.
          </Trans>
        </p>
      ) : (
        <div className={styles.ranked}>
          <BoardChoice current={current.board} onChoose={setBoard} />
          <Places
            board={current.board}
            people={user && friends && rankFriends(current.board, [user, ...friends])}
            loadingLabel={t`Loading your friends`}
          />
        </div>
      )}
      <div className={styles.aside}>
        {link_code && <Invitation code={link_code} />}
        {asked.length > 0 && <Asked people={asked} />}
        <p className={styles.note}>
          <Trans>
            The times of your friends are renewed every hour. Those under 2.50 seconds do not count.
          </Trans>
        </p>
      </div>
    </div>
  );
}

function Requests({ people }: { people: FriendOverview['requests'] }) {
  return (
    <section aria-labelledby="friend-requests" className={styles.requests}>
      <h2 id="friend-requests" className={styles.heading}>
        <Trans>Who asks to be your friend</Trans>
      </h2>
      <ul className={styles.people}>
        {people.map((person) => (
          <Request key={person.username} person={person} />
        ))}
      </ul>
    </section>
  );
}

function Request({ person }: { person: Person }) {
  const name = person.display_name;
  const accept = useFriendChange(
    () => addFriend(person.username),
    () => toast.success(t`You and ${name} are friends`),
  );
  const refuse = useFriendChange(() => removeFriend(person.username));
  return (
    <li className={styles.request}>
      <PersonName person={person} />
      <span className={styles.answers}>
        <Button
          size="small"
          aria-label={t`Accept ${name}`}
          loading={accept.isPending}
          loadingLabel={t`Accepting`}
          disabled={refuse.isPending}
          onClick={() => accept.mutate()}
        >
          <Trans>Accept</Trans>
        </Button>
        <LinkButton
          aria-label={t`Refuse ${name}`}
          disabled={accept.isPending || refuse.isPending}
          onClick={() => refuse.mutate()}
        >
          <Trans>Refuse</Trans>
        </LinkButton>
      </span>
    </li>
  );
}

function Invitation({ code }: { code: string }) {
  const link = new URL(`/friends?code=${code}`, window.location.origin).href;
  const renew = useFriendChange(renewFriendLink, () =>
    toast.success(t`You have a new link`, { description: t`The old one no longer works.` }),
  );
  const canSend = 'share' in navigator;

  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      toast.success(t`Link copied`);
    } catch {
      // Some browsers refuse it. The link can still be copied by hand.
      toast.error(t`The link was not copied`, { description: link });
    }
  }

  async function send() {
    try {
      await navigator.share({ url: link });
    } catch (error) {
      // The user has closed the list of apps.
      if (!(error instanceof DOMException && error.name === 'AbortError')) await copy();
    }
  }

  return (
    <section aria-labelledby="invite-a-friend">
      <h2 id="invite-a-friend" className={styles.heading}>
        <Trans>Invite a friend</Trans>
      </h2>
      <p className={styles.text}>
        <Trans>
          Whoever opens your link and agrees is your friend at once. Friends see each other’s
          profile, also if it is private.
        </Trans>
      </p>
      <Button
        kind="secondary"
        size="small"
        className={styles.send}
        onClick={() => void (canSend ? send() : copy())}
      >
        {canSend ? t`Send your link` : t`Copy your link`}
      </Button>
      <p className={styles.links}>
        {canSend && (
          <LinkButton onClick={() => void copy()}>
            <Trans>Copy it</Trans>
          </LinkButton>
        )}
        <LinkButton disabled={renew.isPending} onClick={() => renew.mutate()}>
          <Trans>Replace it with a new one</Trans>
        </LinkButton>
      </p>
    </section>
  );
}

function Asked({ people }: { people: FriendOverview['asked'] }) {
  const takeBack = useFriendChange(removeFriend);
  return (
    <section aria-labelledby="whom-you-asked">
      <h2 id="whom-you-asked" className={styles.heading}>
        <Trans>Whom you have asked</Trans>
      </h2>
      <ul className={styles.people}>
        {people.map((person) => (
          <li key={person.username} className={styles.askedPerson}>
            <PersonName person={person} />
            <LinkButton
              aria-label={t`Take back the request to ${person.display_name}`}
              disabled={takeBack.isPending}
              onClick={() => takeBack.mutate(person.username)}
            >
              <Trans>Take back</Trans>
            </LinkButton>
          </li>
        ))}
      </ul>
    </section>
  );
}
