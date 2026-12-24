import { type FormEvent, useId, useState } from 'react';

import { countOf } from '@/shared/lib/countOf';
import { Button, Dialog, TextField } from '@/shared/ui';

import type { SolveSession } from '../api/types';
import { useUnsavedSolves } from '../model/unsavedSolves';
import { useSessionChanges } from '../model/useSessionChanges';
import { NAME_MAX_LENGTH } from './sessionName';

/** What the user is about to do with one session. */
export interface SessionQuestion {
  kind: 'rename' | 'delete';
  session: SolveSession;
}

interface SessionQuestionsProps {
  question: SessionQuestion | null;
  onClose: () => void;
  onDeleted: (sessionId: string) => void;
}

/** Asks for the new name of a session, or whether to delete it. */
export function SessionQuestions({ question, onClose, onDeleted }: SessionQuestionsProps) {
  const isKind = (kind: SessionQuestion['kind']) =>
    question?.kind === kind ? question.session : null;
  return (
    <>
      <RenameDialog session={isKind('rename')} onClose={onClose} />
      <DeleteDialog session={isKind('delete')} onClose={onClose} onDeleted={onDeleted} />
    </>
  );
}

interface QuestionProps {
  session: SolveSession | null;
  onClose: () => void;
}

function RenameDialog({ session, onClose }: QuestionProps) {
  const formId = useId();
  const { rename } = useSessionChanges();
  const [asked, setAsked] = useState(session);
  const [name, setName] = useState('');
  const [error, setError] = useState<string>();
  if (session !== asked) {
    setAsked(session);
    if (session) {
      setName(session.name);
      setError(undefined);
    }
  }

  function close() {
    // A request cannot be taken back once it is sent.
    if (rename.isPending) return;
    rename.reset();
    onClose();
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!session || rename.isPending) return;
    const trimmed = name.trim();
    if (!trimmed) setError('Enter a name for the session.');
    else if (trimmed === session.name) close();
    else rename.mutate({ id: session.id, name: trimmed }, { onSuccess: onClose });
  }

  return (
    <Dialog
      open={session !== null}
      onClose={close}
      closeButton={false}
      title="Rename session"
      status={
        rename.isError
          ? { tone: 'error', message: 'The name could not be changed. Try again.' }
          : undefined
      }
      actions={
        <>
          <Button type="submit" form={formId} loading={rename.isPending} loadingLabel="Saving">
            Save name
          </Button>
          <Button kind="secondary" disabled={rename.isPending} onClick={close}>
            Cancel
          </Button>
        </>
      }
    >
      <form id={formId} noValidate style={{ marginTop: 16 }} onSubmit={submit}>
        <TextField
          data-autofocus
          label="Name"
          name="session-name"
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
      closeButton={false}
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
