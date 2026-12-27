import { t } from '@lingui/core/macro';
import { Trans } from '@lingui/react/macro';
import type { UseQueryResult } from '@tanstack/react-query';
import { Check, Folder as FolderIcon, Pencil, Trash2, X } from 'lucide-react';
import { type FormEvent, useEffect, useRef, useState } from 'react';

import { useTimeDecimals } from '@/features/settings';
import { countOf } from '@/shared/lib/countOf';
import { cx } from '@/shared/lib/cx';
import { formatDay, formatDayAndTime } from '@/shared/lib/formatDate';
import { puzzleName, PUZZLES, USUAL_PUZZLE } from '@/shared/lib/puzzles';
import { usePhoneLayout } from '@/shared/lib/usePhoneLayout';
import {
  Button,
  Choice,
  Dialog,
  IconButton,
  LinkButton,
  Skeleton,
  StatusMessage,
  TextField,
} from '@/shared/ui';

import type { SolveSession } from '../api/types';
import { byFolder } from '../lib/folders';
import { formatTime } from '../lib/formatTime';
import { useSessionChanges } from '../model/useSessionChanges';
import { Folder } from './Folder';
import { NAME_MAX_LENGTH } from './sessionName';
import { type SessionQuestion, SessionQuestions } from './SessionQuestions';
import styles from './Sessions.module.css';

const CUBES = PUZZLES.map((puzzle) => ({ value: puzzle, label: puzzleName(puzzle) }));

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
 * The sessions of the user: choose one, begin a new one, rename or delete one,
 * or put it into a folder.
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
          title={t`Sessions`}
          className={styles.sheet}
        >
          {list}
        </Dialog>
      ) : (
        intent && (
          <section aria-labelledby="sessions" className={styles.panel}>
            <div className={styles.head}>
              <h2 id="sessions" className={styles.title}>
                <Trans>Sessions</Trans>
              </h2>
              <IconButton
                autoFocus={intent === 'change'}
                label={t`Close`}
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
        sessions={sessions.data ?? []}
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
  const [puzzle, setPuzzle] = useState(USUAL_PUZZLE);
  const fieldRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (startsNew) fieldRef.current?.focus();
  }, [startsNew]);

  function submit(event: FormEvent) {
    event.preventDefault();
    if (create.isPending) return;
    const trimmed = name.trim();
    if (!trimmed) {
      setNameError(t`Enter a name for the session.`);
      fieldRef.current?.focus();
      return;
    }
    create.mutate({ name: trimmed, puzzle }, { onSuccess: ({ id }) => onSelect(id) });
  }

  return (
    <>
      {sessions.data ? (
        <SessionItems
          sessions={sessions.data}
          currentId={currentId}
          isPhone={isPhone}
          onSelect={onSelect}
          onAsk={onAsk}
        />
      ) : sessions.isError ? (
        <div className={styles.failure}>
          <StatusMessage tone="error">
            <Trans>Your sessions could not be loaded.</Trans>
          </StatusMessage>
          <LinkButton onClick={() => void sessions.refetch()}>
            <Trans>Try again</Trans>
          </LinkButton>
        </div>
      ) : (
        <div className={styles.loading}>
          <p role="status" className="visually-hidden">
            <Trans>Loading your sessions</Trans>
          </p>
          <Skeleton width={140} height={24} />
          <Skeleton width={190} />
          <Skeleton width={160} />
        </div>
      )}
      <form noValidate className={styles.create} onSubmit={submit}>
        <TextField
          ref={fieldRef}
          label={t`New session`}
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
        <Choice
          label={t`Cube of the new session`}
          options={CUBES}
          value={puzzle}
          onChange={setPuzzle}
          className={styles.cube}
        />
        {create.isError && (
          <StatusMessage tone="error" className={styles.notCreated}>
            <Trans>The session could not be created. Try again.</Trans>
          </StatusMessage>
        )}
        <Button
          type="submit"
          size={isPhone ? 'large' : 'small'}
          fullWidth={isPhone}
          loading={create.isPending}
          loadingLabel={t`Creating`}
          className={styles.submit}
        >
          <Trans>Create session</Trans>
        </Button>
        <p className={styles.note}>
          {isPhone
            ? t`Deleting a session also deletes its solves.`
            : t`Each session keeps its own averages. Deleting one also deletes its solves.`}
        </p>
      </form>
    </>
  );
}

interface SessionItemsProps {
  sessions: SolveSession[];
  currentId: string | null;
  isPhone: boolean;
  onSelect: (sessionId: string) => void;
  onAsk: (question: SessionQuestion) => void;
}

/** The sessions in no folder come first, and then the folders with theirs. */
function SessionItems({ sessions, currentId, isPhone, onSelect, onAsk }: SessionItemsProps) {
  const { loose, folders } = byFolder(sessions);
  const itemOf = (session: SolveSession) => (
    <SessionItem
      key={session.id}
      session={session}
      isCurrent={session.id === currentId}
      isPhone={isPhone}
      onSelect={() => onSelect(session.id)}
      onAsk={onAsk}
    />
  );
  return (
    <ul className={styles.sessions}>
      {loose.map(itemOf)}
      {folders.map((folder) => (
        <li key={folder.name}>
          <Folder
            isHeading
            name={folder.name}
            count={folder.sessions.length}
            startsOpen={folder.sessions.some(({ id }) => id === currentId)}
          >
            <div className={cx(styles.actions, styles.folderActions)}>
              <button
                type="button"
                className={styles.action}
                onClick={() => onAsk({ kind: 'renameFolder', folder: folder.name })}
              >
                <Pencil aria-hidden="true" size={16} />
                <Trans>Rename folder</Trans> <span className="visually-hidden">{folder.name}</span>
              </button>
              <button
                type="button"
                className={styles.action}
                onClick={() => onAsk({ kind: 'removeFolder', folder: folder.name })}
              >
                <X aria-hidden="true" size={16} />
                <Trans>
                  Remove <span className="visually-hidden">folder {folder.name}</span>
                </Trans>
              </button>
            </div>
            <ul className={styles.inside}>{folder.sessions.map(itemOf)}</ul>
          </Folder>
        </li>
      ))}
    </ul>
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
  const Name = session.folder === null ? 'h3' : 'h4';
  const { name, solve_count: count, best_ms: best, last_solved_at: last } = session;

  const parts = [count === 0 ? t`No solves yet` : countOf(count, 'solve')];
  if (session.puzzle !== USUAL_PUZZLE) parts.unshift(puzzleName(session.puzzle));
  if (best !== null) parts.push(t`best ${formatTime(best, decimals)}`);
  if (last && isPhone) parts.push(t`last ${formatDay(last)}`);

  return (
    <li className={cx(styles.session, isCurrent && styles.current)}>
      <div className={styles.first}>
        <Name className={styles.name}>{name}</Name>
        {isCurrent ? (
          <p className={styles.inUse}>
            <Check aria-hidden="true" size={18} strokeWidth={3} />
            <Trans>In use</Trans>
          </p>
        ) : (
          <LinkButton className={styles.use} onClick={onSelect}>
            <Trans>
              Use this <span className="visually-hidden">session, {name}</span>
            </Trans>
          </LinkButton>
        )}
      </div>
      <p className={styles.detail}>{parts.join(', ')}</p>
      {last && !isPhone && (
        <p className={styles.detail}>
          <Trans>Last solve {formatDayAndTime(last)}</Trans>
        </p>
      )}
      <div className={styles.actions}>
        <button
          type="button"
          className={styles.action}
          onClick={() => onAsk({ kind: 'rename', session })}
        >
          <Pencil aria-hidden="true" size={16} />
          <Trans>Rename</Trans> <span className="visually-hidden">{name}</span>
        </button>
        <button
          type="button"
          className={styles.action}
          onClick={() => onAsk({ kind: 'move', session })}
        >
          <FolderIcon aria-hidden="true" size={16} />
          <Trans>Move</Trans> <span className="visually-hidden">{name}</span>
        </button>
        <button
          type="button"
          className={cx(styles.action, styles.delete)}
          onClick={() => onAsk({ kind: 'delete', session })}
        >
          <Trash2 aria-hidden="true" size={16} />
          <Trans>Delete</Trans> <span className="visually-hidden">{name}</span>
        </button>
      </div>
    </li>
  );
}
