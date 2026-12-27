import { t } from '@lingui/core/macro';
import { Trans } from '@lingui/react/macro';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';

import { useAuthStore } from '@/features/identity';
import { Button, Dialog, LinkButton, toast } from '@/shared/ui';

import { addFriend, friendshipQuery, removeFriend } from '../api/friendApi';
import type { Person } from '../api/leaderboardApi';
import { useFriendChange } from '../model/useFriendChange';
import styles from './FriendshipStatus.module.css';

/** Whether the user and someone else are friends, and what they can do about it. */
export function FriendshipStatus({ person }: { person: Person }) {
  const name = person.display_name;
  const isPrivate = useAuthStore((state) => state.user?.is_public === false);
  const friendship = useQuery(friendshipQuery(person.username));
  const [isAsking, setIsAsking] = useState(false);
  const add = useFriendChange(
    () => addFriend(person.username),
    (result) => {
      if (result.friendship === 'FRIENDS') toast.success(t`You and ${name} are friends`);
    },
  );
  const remove = useFriendChange(() => removeFriend(person.username));

  const addButton = (label: string) => (
    <Button
      size="small"
      loading={add.isPending}
      loadingLabel={t`One moment`}
      disabled={remove.isPending}
      onClick={() => add.mutate()}
    >
      {label}
    </Button>
  );
  const removeButton = (label: string) => (
    <LinkButton
      className={styles.remove}
      disabled={add.isPending || remove.isPending}
      onClick={() => remove.mutate()}
    >
      {label}
    </LinkButton>
  );

  // Without an answer the profile is still complete.
  if (!friendship.data) return <div className={styles.status} />;
  return (
    <div className={styles.status}>
      {friendship.data === 'NONE' && (
        <>
          {addButton(t`Add as friend`)}
          {isPrivate && (
            <p className={styles.hint}>
              <Trans>{name} then sees your profile, although it is private.</Trans>
            </p>
          )}
        </>
      )}
      {friendship.data === 'ASKED' && (
        <>
          <p>
            <Trans>You have asked {name} to be your friend.</Trans>
          </p>
          {removeButton(t`Take it back`)}
        </>
      )}
      {friendship.data === 'ASKS_YOU' && (
        <>
          <p>
            <Trans>{name} asks to be your friend.</Trans>
          </p>
          <div className={styles.answers}>
            {addButton(t`Accept`)}
            {removeButton(t`Refuse`)}
          </div>
        </>
      )}
      {friendship.data === 'FRIENDS' && (
        <>
          <p>
            <Trans>You are friends.</Trans>
          </p>
          <LinkButton className={styles.remove} onClick={() => setIsAsking(true)}>
            <Trans>End the friendship</Trans>
          </LinkButton>
        </>
      )}
      <Dialog
        open={isAsking}
        onClose={() => setIsAsking(false)}
        title={t`End the friendship with ${name}?`}
        description={t`You no longer see each other’s times among your friends, nor a private profile. Nobody is told.`}
        actions={
          <>
            <Button
              onClick={() => {
                setIsAsking(false);
                remove.mutate();
              }}
            >
              <Trans>End the friendship</Trans>
            </Button>
            <Button kind="secondary" onClick={() => setIsAsking(false)}>
              <Trans>Stay friends</Trans>
            </Button>
          </>
        }
      />
    </div>
  );
}
