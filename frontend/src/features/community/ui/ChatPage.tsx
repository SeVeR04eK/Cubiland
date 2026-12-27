import { t } from '@lingui/core/macro';
import { Trans } from '@lingui/react/macro';
import { useInfiniteQuery } from '@tanstack/react-query';
import { useRef, useState } from 'react';

import { useAuthStore } from '@/features/identity';
import { ApiError } from '@/services/api';
import { loadFailure } from '@/shared/lib/loadFailure';
import { useAddressState } from '@/shared/lib/useAddressState';
import { usePageTitle } from '@/shared/lib/usePageTitle';
import { Button, ButtonLink, Filter, LinkButton, MatPage, TextLink } from '@/shared/ui';

import { type ChatMessage, messagesQuery, type Room } from '../api/chatApi';
import { groupMessages } from '../lib/groupMessages';
import styles from './ChatPage.module.css';
import { MessageActions, type MessageQuestion } from './MessageActions';
import { MessageDay } from './MessageDay';
import { MessageForm } from './MessageForm';

const ROOMS: { room: Room; label: string; about: string }[] = [
  { room: 'GENERAL', label: t`General`, about: t`Everything about cubing.` },
  {
    room: 'QUESTIONS',
    label: t`Questions`,
    about: t`Ask what you are stuck on. No question is silly.`,
  },
];

/** Rooms in which users write to everyone. */
export function ChatPage() {
  usePageTitle(t`Chat`);
  const [inAddress, setRoom] = useAddressState('room');
  const current = ROOMS.find(({ room }) => room === inAddress) ?? ROOMS[0]!;
  const chat = useInfiniteQuery(messagesQuery(current.room));
  const { hasFailed, isRetrying, retry } = loadFailure([chat]);
  const logRef = useRef<HTMLDivElement>(null);
  const [question, setQuestion] = useState<MessageQuestion>();

  if (chat.error instanceof ApiError && chat.error.status === 404) {
    return (
      <MatPage
        cube="lostCorner"
        title={t`The chat is closed`}
        text={t`Nobody can write to others here at the moment.`}
        actions={
          <ButtonLink to="/community">
            <Trans>Go to the leaderboards</Trans>
          </ButtonLink>
        }
      />
    );
  }
  if (hasFailed) {
    return (
      <MatPage
        cube="stuck"
        title={t`The chat did not load`}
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
    <div data-ground="sheet" className={styles.sheet}>
      <div className={styles.head}>
        <h1 className={styles.title}>
          <Trans>Chat</Trans>
        </h1>
        <div role="group" aria-label={t`Room`} className={styles.rooms}>
          {ROOMS.map(({ room, label }) => (
            <Filter
              key={room}
              selected={room === current.room}
              onSelect={() => setRoom(room === 'GENERAL' ? '' : room)}
            >
              {label}
            </Filter>
          ))}
        </div>
        <p className={styles.about}>{current.about}</p>
      </div>
      {/* Its own scroll area, so that the newest message and the form stay in sight. */}
      <div
        ref={logRef}
        role="log"
        aria-label={t`Messages in ${current.label}`}
        aria-busy={chat.isPending || chat.isFetchingNextPage}
        tabIndex={0}
        className={styles.log}
      >
        <div>
          {chat.hasNextPage && (
            <p className={styles.older}>
              <LinkButton disabled={chat.isFetchingNextPage} onClick={() => chat.fetchNextPage()}>
                {chat.isFetchingNextPage ? t`Loading older messages` : t`Older messages`}
              </LinkButton>
            </p>
          )}
          {chat.isPending && (
            <p role="status" className="visually-hidden">
              <Trans>Loading the messages</Trans>
            </p>
          )}
          {chat.data && messagesOf(chat.data.pages).length === 0 && (
            <p className={styles.empty}>
              <Trans>Nobody has written here yet. You can be the first.</Trans>
            </p>
          )}
          {groupMessages(messagesOf(chat.data?.pages ?? [])).map((day) => (
            <MessageDay key={day.at} day={day} onAsk={setQuestion} />
          ))}
        </div>
      </div>
      <Writing
        room={current.room}
        // The end of a list that grows upwards.
        onSent={() => logRef.current?.scrollTo({ top: 0 })}
      />
      <MessageActions question={question} onClose={() => setQuestion(undefined)} />
    </div>
  );
}

function Writing({ room, onSent }: { room: Room; onSent: () => void }) {
  const user = useAuthStore((state) => state.user);
  if (user?.is_hidden) {
    return (
      <p className={styles.closed}>
        <Trans>
          An administrator has hidden your profile, so you cannot write here.{' '}
          <TextLink to="/account">See your account</TextLink>
        </Trans>
      </p>
    );
  }
  if (user && !user.is_public) {
    return (
      <p className={styles.closed}>
        <Trans>
          Others see who writes here, and your profile is private.{' '}
          <TextLink to="/account">Make it public in your account</TextLink> to join in.
        </Trans>
      </p>
    );
  }
  // Each room keeps its own unfinished text.
  return <MessageForm key={room} room={room} onSent={onSent} />;
}

/** The oldest first. A new message moves the others on, so that a page can repeat one. */
function messagesOf(pages: { items: ChatMessage[] }[]): ChatMessage[] {
  const all = pages.flatMap(({ items }) => items);
  return [...new Map(all.map((message) => [message.id, message])).values()].reverse();
}
