import { type UseQueryResult, useMutation, useQueryClient } from '@tanstack/react-query';
import { Pencil, Trash2 } from 'lucide-react';
import { type FormEvent, useId, useState } from 'react';

import { ApiError } from '@/services/api';
import { Button, Dialog, IconButton, StatusMessage, TextField } from '@/shared/ui';

import { sessionsQuery } from '../api/queries';
import { createSession, deleteSession, renameSession } from '../api/solvingApi';
import type { SolveSession } from '../api/types';
import styles from './SessionsDialog.module.css';

const NAME_MAX_LENGTH = 50;

type View =
  | { kind: 'list' }
  | { kind: 'rename'; session: SolveSession }
  | { kind: 'delete'; session: SolveSession };

interface SessionsDialogProps {
  open: boolean;
  sessions: UseQueryResult<SolveSession[]>;
  /** The session new solves go into. */
  currentId: string | null;
  onClose: () => void;
  onSelect: (sessionId: string) => void;
  onDeleted: (sessionId: string) => void;
}

const solveCount = (count: number) => `${count} ${count === 1 ? 'solve' : 'solves'}`;

/** The user's sessions: choose one, start a new one, rename or delete one. */
export function SessionsDialog({
  open,
  sessions,
  currentId,
  onClose,
  onSelect,
  onDeleted,
}: SessionsDialogProps) {
  const queryClient = useQueryClient();
  const formId = useId();
  const [view, setView] = useState<View>({ kind: 'list' });
  const [name, setName] = useState('');
  const [nameError, setNameError] = useState<string>();

  /** Shows a change at once; the list is loaded again in the background. */
  function update(change: (sessions: SolveSession[]) => SolveSession[]) {
    queryClient.setQueryData(sessionsQuery().queryKey, (current) => current && change(current));
    void queryClient.invalidateQueries({ queryKey: sessionsQuery().queryKey });
  }

  function show(next: View) {
    setView(next);
    setName(next.kind === 'rename' ? next.session.name : '');
    setNameError(undefined);
    create.reset();
    rename.reset();
    remove.reset();
  }

  const create = useMutation({
    mutationFn: createSession,
    onSuccess: (session) => {
      update((current) => [session, ...current]);
      show({ kind: 'list' });
      onSelect(session.id);
    },
  });
  const rename = useMutation({
    mutationFn: ({ id, name: newName }: { id: string; name: string }) => renameSession(id, newName),
    onSuccess: (session) => {
      update((current) => current.map((item) => (item.id === session.id ? session : item)));
      show({ kind: 'list' });
    },
  });
  const remove = useMutation({
    mutationFn: async (session: SolveSession) => {
      try {
        await deleteSession(session.id);
      } catch (error) {
        // Already deleted, for example in another tab.
        if (!(error instanceof ApiError && error.status === 404)) throw error;
      }
    },
    onSuccess: (_, session) => {
      queryClient.removeQueries({ queryKey: ['solves', 'recent', session.id] });
      update((current) => current.filter((item) => item.id !== session.id));
      onDeleted(session.id);
      show({ kind: 'list' });
    },
  });
  const busy = create.isPending || rename.isPending || remove.isPending;

  function close() {
    // A request cannot be taken back once it is sent.
    if (busy) return;
    show({ kind: 'list' });
    onClose();
  }

  function submitName(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    const trimmed = name.trim();
    if (!trimmed) {
      setNameError('Enter a name for the session.');
      return;
    }
    if (view.kind === 'rename') rename.mutate({ id: view.session.id, name: trimmed });
    else create.mutate(trimmed);
  }

  const nameField = (label: string) => (
    <TextField
      label={label}
      name="session-name"
      autoComplete="off"
      autoFocus={view.kind === 'rename'}
      maxLength={NAME_MAX_LENGTH}
      value={name}
      error={nameError}
      className={styles.nameField}
      onChange={(event) => {
        setName(event.target.value);
        setNameError(undefined);
      }}
    />
  );

  if (view.kind === 'delete') {
    const { session } = view;
    return (
      <Dialog
        open={open}
        onClose={close}
        title="Delete session?"
        description={
          session.solve_count === 0
            ? `${session.name} has no solves. This cannot be undone.`
            : `${session.name} and its ${solveCount(session.solve_count)} will be deleted from your history. This cannot be undone.`
        }
        status={
          remove.isError
            ? { tone: 'error', message: 'The session was not deleted. Try again in a moment.' }
            : undefined
        }
        actions={
          <>
            <Button
              kind="secondary"
              autoFocus
              disabled={busy}
              onClick={() => show({ kind: 'list' })}
            >
              Cancel
            </Button>
            <Button
              kind="destructive"
              loading={busy}
              loadingLabel="Deleting…"
              onClick={() => remove.mutate(session)}
            >
              Confirm delete
            </Button>
          </>
        }
      />
    );
  }

  if (view.kind === 'rename') {
    return (
      <Dialog
        open={open}
        onClose={close}
        title="Rename session"
        status={
          rename.isError
            ? { tone: 'error', message: 'The name was not changed. Try again in a moment.' }
            : undefined
        }
        actions={
          <>
            <Button kind="secondary" disabled={busy} onClick={() => show({ kind: 'list' })}>
              Cancel
            </Button>
            <Button type="submit" form={formId} loading={busy} loadingLabel="Saving…">
              Save name
            </Button>
          </>
        }
      >
        <form id={formId} noValidate onSubmit={submitName}>
          {nameField('Session name')}
        </form>
      </Dialog>
    );
  }

  return (
    <Dialog
      open={open}
      onClose={close}
      title="Sessions"
      description="New solves are saved in the session you choose."
      status={
        create.isError
          ? { tone: 'error', message: 'The session was not created. Try again in a moment.' }
          : undefined
      }
    >
      {sessions.data ? (
        // A session that is being created is chosen once it exists, so nothing
        // else can be chosen or opened until then.
        <ul className={styles.list}>
          {sessions.data.map((session) => (
            <li key={session.id} className={styles.row}>
              <button
                type="button"
                aria-current={session.id === currentId || undefined}
                className={styles.choice}
                disabled={busy}
                onClick={() => onSelect(session.id)}
              >
                <span className={styles.name}>{session.name}</span>
                <span className={styles.count}>{solveCount(session.solve_count)}</span>
              </button>
              <IconButton
                variant="ghost"
                label={`Rename ${session.name}`}
                icon={<Pencil size={18} />}
                disabled={busy}
                onClick={() => show({ kind: 'rename', session })}
              />
              <IconButton
                variant="ghost"
                label={`Delete ${session.name}`}
                icon={<Trash2 size={18} />}
                disabled={busy}
                onClick={() => show({ kind: 'delete', session })}
              />
            </li>
          ))}
        </ul>
      ) : sessions.isError ? (
        <div className={styles.unavailable}>
          <StatusMessage tone="error">Your sessions could not be loaded.</StatusMessage>
          <Button kind="secondary" onClick={() => void sessions.refetch()}>
            Retry
          </Button>
        </div>
      ) : (
        <p role="status" className={styles.loading}>
          Loading your sessions…
        </p>
      )}
      <form noValidate className={styles.create} onSubmit={submitName}>
        {nameField('New session')}
        <Button
          type="submit"
          kind="secondary"
          loading={create.isPending}
          loadingLabel="Creating…"
          className={styles.createButton}
        >
          Create
        </Button>
      </form>
    </Dialog>
  );
}
