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
  { room: 'GENERAL', label: 'General', about: 'Everything about cubing.' },
  {
    room: 'QUESTIONS',
    label: 'Questions',
    about: 'Ask what you are stuck on. No question is silly.',
  },
];

/** Rooms in which users write to everyone. */
export function ChatPage() {
  usePageTitle('Chat');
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
        title="The chat is closed"
        text="Nobody can write to others here at the moment."
        actions={<ButtonLink to="/community">Go to the leaderboards</ButtonLink>}
      />
    );
  }
  if (hasFailed) {
    return (
      <MatPage
        cube="stuck"
        title="The chat did not load"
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
    <div data-ground="sheet" className={styles.sheet}>
      <div className={styles.head}>
        <h1 className={styles.title}>Chat</h1>
        <div role="group" aria-label="Room" className={styles.rooms}>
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
        aria-label={`Messages in ${current.label}`}
        aria-busy={chat.isPending || chat.isFetchingNextPage}
        tabIndex={0}
        className={styles.log}
      >
        <div>
          {chat.hasNextPage && (
            <p className={styles.older}>
              <LinkButton disabled={chat.isFetchingNextPage} onClick={() => chat.fetchNextPage()}>
                {chat.isFetchingNextPage ? 'Loading older messages' : 'Older messages'}
              </LinkButton>
            </p>
          )}
          {chat.isPending && (
            <p role="status" className="visually-hidden">
              Loading the messages
            </p>
          )}
          {chat.data && messagesOf(chat.data.pages).length === 0 && (
            <p className={styles.empty}>Nobody has written here yet. You can be the first.</p>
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
        An administrator has hidden your profile, so you cannot write here.{' '}
        <TextLink to="/account">See your account</TextLink>
      </p>
    );
  }
  if (user && !user.is_public) {
    return (
      <p className={styles.closed}>
        Others see who writes here, and your profile is private.{' '}
        <TextLink to="/account">Make it public in your account</TextLink> to join in.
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
