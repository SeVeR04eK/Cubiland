import { useMutation, useQueryClient } from '@tanstack/react-query';
import { type FormEvent, type KeyboardEvent, useRef, useState } from 'react';

import { ApiError } from '@/services/api';
import { Button, StatusMessage, TextArea, TextLink } from '@/shared/ui';

import { messagesQuery, postMessage, type Room } from '../api/chatApi';
import styles from './MessageForm.module.css';

// As in the backend: community/domain/entities/message.py.
const MAX_LENGTH = 500;
/** From here on, the user should know how much is left. */
const NEARLY_FULL = 400;

/** Writes into a room. */
export function MessageForm({ room, onSent }: { room: Room; onSent: () => void }) {
  const queryClient = useQueryClient();
  const textRef = useRef<HTMLTextAreaElement>(null);
  const [text, setText] = useState('');
  const { queryKey } = messagesQuery(room);
  const post = useMutation({
    mutationFn: () => postMessage(room, text),
    onSuccess: async (message) => {
      // An answer that is on its way does not know the message yet.
      await queryClient.cancelQueries({ queryKey });
      queryClient.setQueryData(queryKey, (data) => {
        const [newest, ...older] = data?.pages ?? [];
        if (!data || !newest) return data;
        return { ...data, pages: [{ ...newest, items: [message, ...newest.items] }, ...older] };
      });
      setText('');
      onSent();
      void queryClient.invalidateQueries({ queryKey });
    },
  });

  function send(event?: FormEvent) {
    event?.preventDefault();
    if (post.isPending || !text.trim()) return;
    post.mutate();
    textRef.current?.focus();
  }

  function sendOnEnter(event: KeyboardEvent) {
    // A keyboard on the screen has no Shift for a new line, and a button beside it.
    const isOnScreen = window.matchMedia?.('(pointer: coarse)').matches;
    if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing || isOnScreen) {
      return;
    }
    event.preventDefault();
    send();
  }

  return (
    <form className={styles.form} onSubmit={send}>
      <TextArea
        ref={textRef}
        label="Your message"
        rows={2}
        maxLength={MAX_LENGTH}
        count={text.length >= NEARLY_FULL ? `${text.length} of ${MAX_LENGTH}` : undefined}
        value={text}
        readOnly={post.isPending}
        onKeyDown={sendOnEnter}
        onChange={(event) => {
          setText(event.target.value);
          post.reset();
        }}
      />
      <Button
        type="submit"
        size="small"
        loading={post.isPending}
        loadingLabel="Sending"
        disabled={!text.trim()}
      >
        Send
      </Button>
      {post.isError ? (
        <StatusMessage tone="error">{whyNotSent(post.error)}</StatusMessage>
      ) : (
        <p className={styles.note}>
          Every user can read it for 90 days. The <TextLink to="/rules">community rules</TextLink>{' '}
          apply.
        </p>
      )}
    </form>
  );
}

function whyNotSent(error: Error): string {
  const status = error instanceof ApiError ? error.status : undefined;
  if (status === 403) return 'It was not sent, because others do not see your profile now.';
  if (status === 429) return 'You have written a lot in a short time. Wait a minute, then send it.';
  return 'The message was not sent. Check your connection, then try again.';
}
