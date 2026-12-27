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
  usePageTitle('Friends');
  const [current, setBoard] = useBoard();
  const overview = useQuery(friendsQuery());
  const { hasFailed, isRetrying, retry } = loadFailure([overview]);

  if (hasFailed) {
    return (
      <MatPage
        cube="stuck"
        title="Your friends did not load"
        text="Check your connection, then load them again."
        actions={
          <Button loading={isRetrying} loadingLabel="Loading" onClick={retry}>
            Load them again
          </Button>
        }
      />
    );
  }

  const { user, friends, requests = [], asked = [], link_code } = overview.data ?? {};
  return (
    <div data-ground="sheet" className={styles.sheet}>
      <h1 className={styles.title}>Friends</h1>
      {requests.length > 0 && <Requests people={requests} />}
      {friends?.length === 0 ? (
        <p className={styles.empty}>
          You have no friends here yet. Send your link to someone who cubes with you, or add people
          on their profiles. You then see here who is faster.
        </p>
      ) : (
        <div className={styles.ranked}>
          <BoardChoice current={current.board} onChoose={setBoard} />
          <Places
            board={current.board}
            people={user && friends && rankFriends(current.board, [user, ...friends])}
            loadingLabel="Loading your friends"
          />
        </div>
      )}
      <div className={styles.aside}>
        {link_code && <Invitation code={link_code} />}
        {asked.length > 0 && <Asked people={asked} />}
        <p className={styles.note}>
          The times of your friends are renewed every hour. Those under 2.50 seconds do not count.
        </p>
      </div>
    </div>
  );
}

function Requests({ people }: { people: FriendOverview['requests'] }) {
  return (
    <section aria-labelledby="friend-requests" className={styles.requests}>
      <h2 id="friend-requests" className={styles.heading}>
        Who asks to be your friend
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
    () => toast.success(`You and ${name} are friends`),
  );
  const refuse = useFriendChange(() => removeFriend(person.username));
  return (
    <li className={styles.request}>
      <PersonName person={person} />
      <span className={styles.answers}>
        <Button
          size="small"
          aria-label={`Accept ${name}`}
          loading={accept.isPending}
          loadingLabel="Accepting"
          disabled={refuse.isPending}
          onClick={() => accept.mutate()}
        >
          Accept
        </Button>
        <LinkButton
          aria-label={`Refuse ${name}`}
          disabled={accept.isPending || refuse.isPending}
          onClick={() => refuse.mutate()}
        >
          Refuse
        </LinkButton>
      </span>
    </li>
  );
}

function Invitation({ code }: { code: string }) {
  const link = new URL(`/friends?code=${code}`, window.location.origin).href;
  const renew = useFriendChange(renewFriendLink, () =>
    toast.success('You have a new link', { description: 'The old one no longer works.' }),
  );
  const canSend = 'share' in navigator;

  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      toast.success('Link copied');
    } catch {
      // Some browsers refuse it. The link can still be copied by hand.
      toast.error('The link was not copied', { description: link });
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
        Invite a friend
      </h2>
      <p className={styles.text}>
        Whoever opens your link and agrees is your friend at once. Friends see each other’s profile,
        also if it is private.
      </p>
      <Button
        kind="secondary"
        size="small"
        className={styles.send}
        onClick={() => void (canSend ? send() : copy())}
      >
        {canSend ? 'Send your link' : 'Copy your link'}
      </Button>
      <p className={styles.links}>
        {canSend && <LinkButton onClick={() => void copy()}>Copy it</LinkButton>}
        <LinkButton disabled={renew.isPending} onClick={() => renew.mutate()}>
          Replace it with a new one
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
        Whom you have asked
      </h2>
      <ul className={styles.people}>
        {people.map((person) => (
          <li key={person.username} className={styles.askedPerson}>
            <PersonName person={person} />
            <LinkButton
              aria-label={`Take back the request to ${person.display_name}`}
              disabled={takeBack.isPending}
              onClick={() => takeBack.mutate(person.username)}
            >
              Take back
            </LinkButton>
          </li>
        ))}
      </ul>
    </section>
  );
}
