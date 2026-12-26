import { useMutation, useQueryClient } from '@tanstack/react-query';
import { FileUp } from 'lucide-react';
import { type ChangeEvent, useRef, useState } from 'react';

import { importSessions } from '@/features/solving';
import { countOf } from '@/shared/lib/countOf';
import { Button, Checkbox, Dialog, toast } from '@/shared/ui';

import { type CsTimerFile, type FileSession, readCsTimerFile } from '../lib/csTimerFile';
import styles from './ImportDialog.module.css';

interface ImportDialogProps {
  open: boolean;
  onClose: () => void;
}

/** Adds the solves from a file of csTimer to the user's own. */
export function ImportDialog({ open, onClose }: ImportDialogProps) {
  const queryClient = useQueryClient();
  const fileRef = useRef<HTMLInputElement>(null);
  const readingRef = useRef<File>(null);
  const [file, setFile] = useState<CsTimerFile | null>(null);
  const [isUnknown, setIsUnknown] = useState(false);
  const [left, setLeft] = useState<ReadonlySet<number>>(new Set());
  const [done, setDone] = useState(0);

  const chosen = file?.sessions.filter(({ id, isUsable }) => isUsable && !left.has(id)) ?? [];
  const count = chosen.reduce((sum, { solves }) => sum + solves.length, 0);
  const saving = useMutation({
    mutationFn: () => {
      setDone(0);
      return importSessions(queryClient, chosen, setDone);
    },
    onSuccess: (added) => {
      const known = count - added;
      toast.success(
        added === 0 ? 'You already have these solves' : `${countOf(added, 'solve')} imported`,
        {
          description:
            added > 0 && known > 0
              ? `You already had the other ${known.toLocaleString('en-GB')}.`
              : undefined,
        },
      );
      leave();
    },
  });

  function leave() {
    readingRef.current = null;
    setFile(null);
    setIsUnknown(false);
    setLeft(new Set());
    saving.reset();
    onClose();
  }

  async function read(event: ChangeEvent<HTMLInputElement>) {
    const [picked] = event.target.files ?? [];
    if (!picked) return;
    // The same file can be chosen again after it was changed.
    event.target.value = '';
    readingRef.current = picked;
    const text = await picked.text().catch(() => '');
    // Another file was chosen meanwhile, or the dialog closed.
    if (readingRef.current !== picked) return;
    const next = readCsTimerFile(text);
    saving.reset();
    setLeft(new Set());
    setFile(next);
    setIsUnknown(next === null);
  }

  const isUseless = file !== null && !file.sessions.some(({ isUsable }) => isUsable);
  let status;
  if (isUnknown) {
    status = {
      tone: 'error' as const,
      message: 'This is not a file from csTimer. Choose another one.',
    };
  } else if (isUseless) {
    status = { tone: 'error' as const, message: 'This file has no solves of the 3×3×3.' };
  } else if (saving.isError) {
    status = {
      tone: 'error' as const,
      message: 'Not all solves could be imported. Try again; none is added twice.',
    };
  }

  return (
    <Dialog
      open={open}
      onClose={() => {
        // A part that is on its way cannot be taken back.
        if (!saving.isPending) leave();
      }}
      title="Import from csTimer"
      description={
        file && !isUseless
          ? 'Choose the sessions that you want here.'
          : 'In csTimer, open Export and choose “Export to file”. Then choose that file here.'
      }
      status={status}
      actions={
        <>
          {file && !isUseless ? (
            <Button
              loading={saving.isPending}
              loadingLabel="Importing"
              disabled={count === 0}
              onClick={() => saving.mutate()}
            >
              Import {countOf(count, 'solve')}
            </Button>
          ) : (
            <Button icon={<FileUp size={18} />} onClick={() => fileRef.current?.click()}>
              Choose file
            </Button>
          )}
          <Button kind="secondary" disabled={saving.isPending} onClick={leave}>
            Cancel
          </Button>
        </>
      }
    >
      <input
        ref={fileRef}
        type="file"
        accept=".txt,.json,text/plain,application/json"
        aria-label="File from csTimer"
        tabIndex={-1}
        className="visually-hidden"
        onChange={(event) => void read(event)}
      />
      {file && !isUseless && (
        <SessionList
          file={file}
          left={left}
          disabled={saving.isPending}
          onChange={(id, isChosen) => {
            const next = new Set(left);
            if (isChosen) next.delete(id);
            else next.add(id);
            setLeft(next);
          }}
        />
      )}
      <p role="status" className={styles.progress}>
        {saving.isPending &&
          count > 1_000 &&
          `${done.toLocaleString('en-GB')} of ${countOf(count, 'solve')}`}
      </p>
    </Dialog>
  );
}

interface SessionListProps {
  file: CsTimerFile;
  /** Those that the user does not want. */
  left: ReadonlySet<number>;
  disabled: boolean;
  onChange: (id: number, isChosen: boolean) => void;
}

function SessionList({ file, left, disabled, onChange }: SessionListProps) {
  const others = file.sessions.filter(({ isUsable }) => !isUsable);
  const nameAll = (sessions: FileSession[]) => sessions.map(({ name }) => name).join(', ');
  return (
    <>
      <fieldset disabled={disabled} className={styles.sessions}>
        <legend className="visually-hidden">Sessions to import</legend>
        {file.sessions
          .filter(({ isUsable }) => isUsable)
          .map(({ id, name, solves }) => (
            <Checkbox
              key={id}
              checked={!left.has(id)}
              onChange={(isChosen) => onChange(id, isChosen)}
              className={styles.session}
            >
              <span className={styles.name}>{name}</span>{' '}
              <span className={styles.count}>{countOf(solves.length, 'solve')}</span>
            </Checkbox>
          ))}
      </fieldset>
      <p className={styles.note}>
        They go into your session with the same name, or into a new one.
        {others.length > 0 && ` Left out, because they are not for the 3×3×3: ${nameAll(others)}.`}
        {file.undated > 0 &&
          ` ${countOf(file.undated, 'solve')} ${file.undated === 1 ? 'has' : 'have'} no date in the file, so ${file.undated === 1 ? 'its' : 'theirs'} is made up.`}
      </p>
    </>
  );
}
