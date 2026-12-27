import { t } from '@lingui/core/macro';
import { Trans } from '@lingui/react/macro';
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
  usePageTitle(t`Invitation`);
  const username = useAuthStore((state) => state.user?.username);
  const inviter = useQuery(inviterQuery(code));
  const { hasFailed, isRetrying, retry } = loadFailure([inviter]);

  if (inviter.error instanceof ApiError && [404, 422].includes(inviter.error.status)) {
    return (
      <MatPage
        cube="lostCorner"
        title={t`This link no longer works`}
        text={t`Its owner has a new one, or has deleted their account. Ask them to send you the new link.`}
        actions={
          <ButtonLink to="/">
            <Trans>Go to the overview</Trans>
          </ButtonLink>
        }
      />
    );
  }
  if (hasFailed) {
    return (
      <MatPage
        cube="stuck"
        title={t`The invitation did not load`}
        text={t`Check your connection, then load it again.`}
        actions={
          <Button loading={isRetrying} loadingLabel={t`Loading`} onClick={retry}>
            <Trans>Load it again</Trans>
          </Button>
        }
      />
    );
  }
  if (!inviter.data) {
    return (
      <main data-ground="mat" style={{ flex: 1 }}>
        <p role="status" className="visually-hidden">
          <Trans>Loading the invitation</Trans>
        </p>
      </main>
    );
  }

  const { display_name: name } = inviter.data;
  if (username === inviter.data.username) {
    return (
      <PersonMat
        person={inviter.data}
        title={t`This is your own link`}
        text={t`Send it to someone who cubes with you. Whoever opens it and agrees is your friend.`}
        actions={
          <ButtonLink to={FRIENDS}>
            <Trans>Go to your friends</Trans>
          </ButtonLink>
        }
      />
    );
  }
  const title = t`${name} asks you to be friends`;
  if (username) {
    return (
      <PersonMat
        person={inviter.data}
        title={title}
        text={t`Friends compare their best times, and see each other’s profile, also if it is private.`}
        actions={<Answer code={code} name={name} />}
      />
    );
  }
  const state: LoginLocationState = { from: `/friends?code=${encodeURIComponent(code)}` };
  return (
    <PersonMat
      person={inviter.data}
      title={title}
      text={t`Cubiland is a place to learn and practise solving the cube. Friends compare their best times there. If you are new, create an account, and then open this link again.`}
      actions={
        <>
          <ButtonLink to="/register" state={state}>
            <Trans>Create an account</Trans>
          </ButtonLink>
          <ButtonLink to="/login" state={state} kind="secondary">
            <Trans>Sign in</Trans>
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
      toast.success(t`You and ${name} are friends`);
      void navigate(FRIENDS, { replace: true });
    },
  );
  return (
    <>
      <Button
        loading={accept.isPending}
        loadingLabel={t`One moment`}
        onClick={() => accept.mutate()}
      >
        <Trans>Become friends</Trans>
      </Button>
      <ButtonLink to="/" kind="secondary">
        <Trans>Not now</Trans>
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
