import { useQuery } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { Navigate, useNavigate, useSearchParams } from 'react-router';

import { type LoginLocationState, pictureOf, useAuthStore } from '@/features/identity';
import { ApiError } from '@/services/api';
import { loadFailure } from '@/shared/lib/loadFailure';
import { usePageTitle } from '@/shared/lib/usePageTitle';
import { Avatar, Button, ButtonLink, MatPage, toast } from '@/shared/ui';

import { acceptFriendLink, inviterQuery } from '../api/friendApi';
import type { Person } from '../api/leaderboardApi';
import { useFriendChange } from '../model/useFriendChange';

const FRIENDS = '/community/friends';

/** Where the link leads that users send to their friends, /friends?code=… */
export function InvitationPage() {
  const code = useSearchParams()[0].get('code');
  if (!code) return <Navigate to={FRIENDS} replace />;
  return (
    <>
      <meta name="robots" content="noindex" />
      <Invitation key={code} code={code} />
    </>
  );
}

function Invitation({ code }: { code: string }) {
  usePageTitle('Invitation');
  const username = useAuthStore((state) => state.user?.username);
  const inviter = useQuery(inviterQuery(code));
  const { hasFailed, isRetrying, retry } = loadFailure([inviter]);

  if (inviter.error instanceof ApiError && [404, 422].includes(inviter.error.status)) {
    return (
      <MatPage
        cube="lostCorner"
        title="This link no longer works"
        text="Its owner has a new one, or has deleted their account. Ask them to send you the new link."
        actions={<ButtonLink to="/">Go to the overview</ButtonLink>}
      />
    );
  }
  if (hasFailed) {
    return (
      <MatPage
        cube="stuck"
        title="The invitation did not load"
        text="Check your connection, then load it again."
        actions={
          <Button loading={isRetrying} loadingLabel="Loading" onClick={retry}>
            Load it again
          </Button>
        }
      />
    );
  }
  if (!inviter.data) {
    return (
      <main data-ground="mat" style={{ flex: 1 }}>
        <p role="status" className="visually-hidden">
          Loading the invitation
        </p>
      </main>
    );
  }

  const { display_name: name } = inviter.data;
  if (username === inviter.data.username) {
    return (
      <PersonMat
        person={inviter.data}
        title="This is your own link"
        text="Send it to someone who cubes with you. Whoever opens it and agrees is your friend."
        actions={<ButtonLink to={FRIENDS}>Go to your friends</ButtonLink>}
      />
    );
  }
  const title = `${name} asks you to be friends`;
  if (username) {
    return (
      <PersonMat
        person={inviter.data}
        title={title}
        text="Friends compare their best times, and see each other’s profile, also if it is private."
        actions={<Answer code={code} name={name} />}
      />
    );
  }
  const state: LoginLocationState = { from: `/friends?code=${encodeURIComponent(code)}` };
  return (
    <PersonMat
      person={inviter.data}
      title={title}
      text="Cubiland is a place to learn and practise solving the cube. Friends compare their best times there. If you are new, create an account, and then open this link again."
      actions={
        <>
          <ButtonLink to="/register" state={state}>
            Create an account
          </ButtonLink>
          <ButtonLink to="/login" state={state} kind="secondary">
            Sign in
          </ButtonLink>
        </>
      }
    />
  );
}

function Answer({ code, name }: { code: string; name: string }) {
  const navigate = useNavigate();
  const accept = useFriendChange(
    () => acceptFriendLink(code),
    () => {
      toast.success(`You and ${name} are friends`);
      void navigate(FRIENDS, { replace: true });
    },
  );
  return (
    <>
      <Button loading={accept.isPending} loadingLabel="One moment" onClick={() => accept.mutate()}>
        Become friends
      </Button>
      <ButtonLink to="/" kind="secondary">
        Not now
      </ButtonLink>
    </>
  );
}

interface PersonMatProps {
  person: Person;
  title: string;
  text: string;
  actions: ReactNode;
}

function PersonMat({ person, ...rest }: PersonMatProps) {
  return (
    <MatPage
      {...rest}
      picture={<Avatar name={person.display_name} picture={pictureOf(person)} size={184} />}
    />
  );
}
