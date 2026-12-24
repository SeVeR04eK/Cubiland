import type { UseQueryResult } from '@tanstack/react-query';
import { Check, Pencil, Trash2, X } from 'lucide-react';
import { type FormEvent, useEffect, useRef, useState } from 'react';

import { useTimeDecimals } from '@/features/settings';
import { countOf } from '@/shared/lib/countOf';
import { cx } from '@/shared/lib/cx';
import { formatDay, formatDayAndTime } from '@/shared/lib/formatDate';
import { usePhoneLayout } from '@/shared/lib/usePhoneLayout';
import {
  Button,
  Dialog,
  IconButton,
  LinkButton,
  Skeleton,
  StatusMessage,
  TextField,
} from '@/shared/ui';

import type { SolveSession } from '../api/types';
import { formatTime } from '../lib/formatTime';
import { useSessionChanges } from '../model/useSessionChanges';
import { NAME_MAX_LENGTH } from './sessionName';
import { type SessionQuestion, SessionQuestions } from './SessionQuestions';
import styles from './Sessions.module.css';

interface SessionsProps {
  /** Whether they are open, and whether the user wants to begin a new one. */
  intent: 'new' | 'change' | null;
  sessions: UseQueryResult<SolveSession[]>;
  /** The session new solves go into. */
  currentId: string | null;
  onClose: () => void;
  onSelect: (sessionId: string) => void;
  onDeleted: (sessionId: string) => void;
}

/**
 * The sessions of the user: choose one, begin a new one, rename or delete one.
 * They stand in the sheet beside the timer; on a phone they rise over it.
 */
export function Sessions({
  intent,
  sessions,
  currentId,
  onClose,
  onSelect,
  onDeleted,
}: SessionsProps) {
  const isPhone = usePhoneLayout();
  const [question, setQuestion] = useState<SessionQuestion | null>(null);

  const list = (
    <SessionList
      isPhone={isPhone}
      startsNew={intent === 'new'}
      sessions={sessions}
      currentId={currentId}
      onSelect={onSelect}
      onAsk={setQuestion}
    />
  );
  return (
    <>
      {isPhone ? (
        <Dialog
          sheet
          open={intent !== null}
          onClose={onClose}
          title="Sessions"
          className={styles.sheet}
        >
          {list}
        </Dialog>
      ) : (
        intent && (
          <section aria-labelledby="sessions" className={styles.panel}>
            <div className={styles.head}>
              <h2 id="sessions" className={styles.title}>
                Sessions
              </h2>
              <IconButton
                autoFocus={intent === 'change'}
                label="Close"
                variant="ghost"
                icon={<X size={22} />}
                className={styles.close}
                onClick={onClose}
              />
            </div>
            {list}
          </section>
        )
      )}
      <SessionQuestions
        question={question}
        onClose={() => setQuestion(null)}
        onDeleted={onDeleted}
      />
    </>
  );
}

interface SessionListProps extends Pick<SessionsProps, 'sessions' | 'currentId' | 'onSelect'> {
  isPhone: boolean;
  startsNew: boolean;
  onAsk: (question: SessionQuestion) => void;
}

function SessionList({
  isPhone,
  startsNew,
  sessions,
  currentId,
  onSelect,
  onAsk,
}: SessionListProps) {
  const { create } = useSessionChanges();
  const [name, setName] = useState('');
  const [nameError, setNameError] = useState<string>();
  const fieldRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (startsNew) fieldRef.current?.focus();
  }, [startsNew]);

  function submit(event: FormEvent) {
    event.preventDefault();
    if (create.isPending) return;
    const trimmed = name.trim();
    if (!trimmed) {
      setNameError('Enter a name for the session.');
      fieldRef.current?.focus();
      return;
    }
    create.mutate(trimmed, { onSuccess: ({ id }) => onSelect(id) });
  }

  return (
    <>
      {sessions.data ? (
        <ul className={styles.sessions}>
          {sessions.data.map((session) => (
            <SessionItem
              key={session.id}
              session={session}
              isCurrent={session.id === currentId}
              isPhone={isPhone}
              onSelect={() => onSelect(session.id)}
              onAsk={onAsk}
            />
          ))}
        </ul>
      ) : sessions.isError ? (
        <div className={styles.failure}>
          <StatusMessage tone="error">Your sessions could not be loaded.</StatusMessage>
          <LinkButton onClick={() => void sessions.refetch()}>Try again</LinkButton>
        </div>
      ) : (
        <div className={styles.loading}>
          <p role="status" className="visually-hidden">
            Loading your sessions
          </p>
          <Skeleton width={140} height={24} />
          <Skeleton width={190} />
          <Skeleton width={160} />
        </div>
      )}
      <form noValidate className={styles.create} onSubmit={submit}>
        <TextField
          ref={fieldRef}
          label="New session"
          name="session-name"
          autoComplete="off"
          maxLength={NAME_MAX_LENGTH}
          value={name}
          error={nameError}
          onChange={(event) => {
            setName(event.target.value);
            setNameError(undefined);
          }}
        />
        {create.isError && (
          <StatusMessage tone="error" className={styles.notCreated}>
            The session could not be created. Try again.
          </StatusMessage>
        )}
        <Button
          type="submit"
          size={isPhone ? 'large' : 'small'}
          fullWidth={isPhone}
          loading={create.isPending}
          loadingLabel="Creating"
          className={styles.submit}
        >
          Create session
        </Button>
        <p className={styles.note}>
          {isPhone
            ? 'Deleting a session also deletes its solves.'
            : 'Each session keeps its own averages. Deleting one also deletes its solves.'}
        </p>
      </form>
    </>
  );
}

interface SessionItemProps {
  session: SolveSession;
  isCurrent: boolean;
  isPhone: boolean;
  onSelect: () => void;
  onAsk: (question: SessionQuestion) => void;
}

function SessionItem({ session, isCurrent, isPhone, onSelect, onAsk }: SessionItemProps) {
  const decimals = useTimeDecimals();
  const { name, solve_count: count, best_ms: best, last_solved_at: last } = session;

  const parts = [count === 0 ? 'No solves yet' : countOf(count, 'solve')];
  if (best !== null) parts.push(`best ${formatTime(best, decimals)}`);
  if (last && isPhone) parts.push(`last ${formatDay(last)}`);

  return (
    <li className={cx(styles.session, isCurrent && styles.current)}>
      <div className={styles.first}>
        <h3 className={styles.name}>{name}</h3>
        {isCurrent ? (
          <p className={styles.inUse}>
            <Check aria-hidden="true" size={18} strokeWidth={3} />
            In use
          </p>
        ) : (
          <LinkButton className={styles.use} onClick={onSelect}>
            Use this <span className="visually-hidden">session, {name}</span>
          </LinkButton>
        )}
      </div>
      <p className={styles.detail}>{parts.join(', ')}</p>
      {last && !isPhone && <p className={styles.detail}>Last solve {formatDayAndTime(last)}</p>}
      <div className={styles.actions}>
        <button
          type="button"
          className={styles.action}
          onClick={() => onAsk({ kind: 'rename', session })}
        >
          <Pencil aria-hidden="true" size={16} />
          Rename <span className="visually-hidden">{name}</span>
        </button>
        <button
          type="button"
          className={cx(styles.action, styles.delete)}
          onClick={() => onAsk({ kind: 'delete', session })}
        >
          <Trash2 aria-hidden="true" size={16} />
          Delete <span className="visually-hidden">{name}</span>
        </button>
      </div>
    </li>
  );
}
