import { Check } from 'lucide-react';
import { type FormEvent, type ReactNode, useId, useState } from 'react';

import { countOf } from '@/shared/lib/countOf';
import { cx } from '@/shared/lib/cx';
import { Button, Dialog, TextField } from '@/shared/ui';

import type { SolveSession } from '../api/types';
import { byFolder } from '../lib/folders';
import { useUnsavedSolves } from '../model/unsavedSolves';
import { useSessionChanges } from '../model/useSessionChanges';
import { NAME_MAX_LENGTH } from './sessionName';
import styles from './SessionQuestions.module.css';

/** What the user is about to do with a session or a folder. */
export type SessionQuestion =
  | { kind: 'rename' | 'move' | 'delete'; session: SolveSession }
  | { kind: 'renameFolder' | 'removeFolder'; folder: string };

interface SessionQuestionsProps {
  question: SessionQuestion | null;
  /** All of them, for the folders that there are. */
  sessions: readonly SolveSession[];
  onClose: () => void;
  onDeleted: (sessionId: string) => void;
}

/** Asks for a new name or a folder, or whether to delete a session. */
export function SessionQuestions({
  question,
  sessions,
  onClose,
  onDeleted,
}: SessionQuestionsProps) {
  const sessionFor = (kind: SessionQuestion['kind']) =>
    question && 'session' in question && question.kind === kind ? question.session : null;
  const folderFor = (kind: SessionQuestion['kind']) =>
    question && 'folder' in question && question.kind === kind ? question.folder : null;
  const { folders } = byFolder(sessions);
  return (
    <>
      <RenameSessionDialog session={sessionFor('rename')} onClose={onClose} />
      <MoveDialog
        session={sessionFor('move')}
        folders={folders.map(({ name }) => name)}
        onClose={onClose}
      />
      <DeleteDialog session={sessionFor('delete')} onClose={onClose} onDeleted={onDeleted} />
      <RenameFolderDialog folder={folderFor('renameFolder')} onClose={onClose} />
      <RemoveFolderDialog
        folder={folderFor('removeFolder')}
        count={sessions.filter(({ folder }) => folder === folderFor('removeFolder')).length}
        onClose={onClose}
      />
    </>
  );
}

interface QuestionProps {
  session: SolveSession | null;
  onClose: () => void;
}

function RenameSessionDialog({ session, onClose }: QuestionProps) {
  const { change } = useSessionChanges();
  return (
    <NameDialog
      title="Rename session"
      kind="session"
      current={session?.name ?? null}
      request={change}
      onSave={(name) => {
        if (session) change.mutate({ id: session.id, name }, { onSuccess: onClose });
      }}
      onClose={onClose}
    />
  );
}

interface FolderQuestionProps {
  folder: string | null;
  onClose: () => void;
}

function RenameFolderDialog({ folder, onClose }: FolderQuestionProps) {
  const { changeFolder } = useSessionChanges();
  return (
    <NameDialog
      title="Rename folder"
      description="With the name of another folder, the two become one."
      kind="folder"
      current={folder}
      request={changeFolder}
      onSave={(toFolder) => {
        if (folder) changeFolder.mutate({ folder, toFolder }, { onSuccess: onClose });
      }}
      onClose={onClose}
    />
  );
}

interface NameDialogProps {
  title: string;
  description?: ReactNode;
  kind: 'session' | 'folder';
  /** The name that it has, or null while nothing is asked. */
  current: string | null;
  request: { isPending: boolean; isError: boolean; reset: () => void };
  /** Gets only a name that differs from the current one. */
  onSave: (name: string) => void;
  onClose: () => void;
}

function NameDialog({
  title,
  description,
  kind,
  current,
  request,
  onSave,
  onClose,
}: NameDialogProps) {
  const formId = useId();
  const [asked, setAsked] = useState(current);
  const [name, setName] = useState(current ?? '');
  const [error, setError] = useState<string>();
  if (current !== asked) {
    setAsked(current);
    if (current !== null) {
      setName(current);
      setError(undefined);
    }
  }

  function close() {
    // A request cannot be taken back once it is sent.
    if (request.isPending) return;
    request.reset();
    onClose();
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (current === null || request.isPending) return;
    const trimmed = name.trim();
    if (!trimmed) setError(`Enter a name for the ${kind}.`);
    else if (trimmed === current) close();
    else onSave(trimmed);
  }

  return (
    <Dialog
      open={current !== null}
      onClose={close}
      title={title}
      description={description}
      status={
        request.isError
          ? { tone: 'error', message: 'The name could not be changed. Try again.' }
          : undefined
      }
      actions={
        <>
          <Button type="submit" form={formId} loading={request.isPending} loadingLabel="Saving">
            Save name
          </Button>
          <Button kind="secondary" disabled={request.isPending} onClick={close}>
            Cancel
          </Button>
        </>
      }
    >
      <form id={formId} noValidate className={styles.form} onSubmit={submit}>
        <TextField
          data-autofocus
          label="Name"
          name={`${kind}-name`}
          autoComplete="off"
          maxLength={NAME_MAX_LENGTH}
          value={name}
          error={error}
          onFocus={(event) => event.target.select()}
          onChange={(event) => {
            setName(event.target.value);
            setError(undefined);
          }}
        />
      </form>
    </Dialog>
  );
}

function MoveDialog({ session, folders, onClose }: QuestionProps & { folders: string[] }) {
  const formId = useId();
  const { change } = useSessionChanges();
  const [asked, setAsked] = useState(session);
  const [name, setName] = useState('');
  const [error, setError] = useState<string>();
  if (session !== asked) {
    setAsked(session);
    if (session) {
      setName('');
      setError(undefined);
    }
  }

  function close() {
    if (change.isPending) return;
    change.reset();
    onClose();
  }

  function moveTo(folder: string | null) {
    if (!session || change.isPending) return;
    if (folder === session.folder) close();
    else change.mutate({ id: session.id, folder }, { onSuccess: onClose });
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    const trimmed = name.trim();
    if (trimmed) moveTo(trimmed);
    else setError('Enter a name for the folder.');
  }

  return (
    <Dialog
      open={session !== null}
      onClose={close}
      title={session && `Move ${session.name}`}
      description={
        folders.length > 0
          ? 'Choose a folder, or begin a new one.'
          : 'A folder keeps sessions together, such as the rounds of a competition.'
      }
      status={
        change.isError
          ? { tone: 'error', message: 'The session could not be moved. Try again.' }
          : undefined
      }
      actions={
        <>
          <Button type="submit" form={formId} loading={change.isPending} loadingLabel="Moving">
            Move to new folder
          </Button>
          <Button kind="secondary" disabled={change.isPending} onClick={close}>
            Cancel
          </Button>
        </>
      }
    >
      {folders.length > 0 && (
        <ul className={styles.folders}>
          {[null, ...folders].map((folder) => {
            const isCurrent = folder === session?.folder;
            return (
              <li key={folder ?? ''}>
                <button
                  type="button"
                  aria-current={isCurrent || undefined}
                  disabled={change.isPending}
                  className={cx(styles.folder, folder === null && styles.none)}
                  onClick={() => moveTo(folder)}
                >
                  <span className={styles.name}>{folder ?? 'No folder'}</span>
                  {isCurrent && <Check aria-hidden="true" size={20} strokeWidth={3} />}
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <form id={formId} noValidate className={styles.form} onSubmit={submit}>
        <TextField
          data-autofocus={folders.length === 0 || undefined}
          label="New folder"
          name="folder-name"
          autoComplete="off"
          maxLength={NAME_MAX_LENGTH}
          value={name}
          error={error}
          onChange={(event) => {
            setName(event.target.value);
            setError(undefined);
          }}
        />
      </form>
    </Dialog>
  );
}

function RemoveFolderDialog({ folder, count, onClose }: FolderQuestionProps & { count: number }) {
  const { changeFolder } = useSessionChanges();

  function close() {
    if (changeFolder.isPending) return;
    changeFolder.reset();
    onClose();
  }

  return (
    <Dialog
      open={folder !== null}
      onClose={close}
      title={folder && `Remove the folder ${folder}?`}
      description={
        count === 1
          ? 'Its session stays, with all its solves.'
          : `Its ${countOf(count, 'session')} stay, with all their solves.`
      }
      status={
        changeFolder.isError
          ? { tone: 'error', message: 'The folder could not be removed. Try again.' }
          : undefined
      }
      actions={
        <>
          <Button
            loading={changeFolder.isPending}
            loadingLabel="Removing"
            onClick={() => {
              if (folder) changeFolder.mutate({ folder, toFolder: null }, { onSuccess: onClose });
            }}
          >
            Remove folder
          </Button>
          <Button data-autofocus kind="secondary" disabled={changeFolder.isPending} onClick={close}>
            Cancel
          </Button>
        </>
      }
    />
  );
}

function DeleteDialog({
  session,
  onClose,
  onDeleted,
}: QuestionProps & Pick<SessionQuestionsProps, 'onDeleted'>) {
  const { remove } = useSessionChanges();
  // They go with the session, although the API does not know them yet.
  const waiting = useUnsavedSolves(
    ({ solves }) => solves.filter((solve) => solve.session_id === session?.id).length,
  );

  function close() {
    if (remove.isPending) return;
    remove.reset();
    onClose();
  }

  function confirm(asked: SolveSession) {
    remove.mutate(asked, {
      onSuccess: () => {
        onClose();
        onDeleted(asked.id);
      },
    });
  }

  return (
    <Dialog
      open={session !== null}
      onClose={close}
      title={session && `Delete ${session.name}?`}
      description={session && `${lossOf(session.solve_count + waiting)} This cannot be undone.`}
      status={
        remove.isError
          ? { tone: 'error', message: 'The session could not be deleted. Try again.' }
          : undefined
      }
      actions={
        <>
          <Button
            kind="destructive"
            loading={remove.isPending}
            loadingLabel="Deleting"
            onClick={() => session && confirm(session)}
          >
            Delete session
          </Button>
          <Button data-autofocus kind="secondary" disabled={remove.isPending} onClick={close}>
            Cancel
          </Button>
        </>
      }
    />
  );
}

function lossOf(count: number): string {
  if (count === 0) return 'It has no solves.';
  if (count === 1) return 'Its solve is deleted too.';
  return `Its ${countOf(count, 'solve')} are deleted too.`;
}
