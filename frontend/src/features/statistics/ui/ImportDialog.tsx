import { formatNumber, LOCALE } from '@/shared/i18n';
import { ph, plural, t } from '@lingui/core/macro';
import { Trans } from '@lingui/react/macro';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { FileUp } from 'lucide-react';
import { type ChangeEvent, useRef, useState } from 'react';

import { importSessions } from '@/features/solving';
import { countOf } from '@/shared/lib/countOf';
import { puzzleName, PUZZLES, USUAL_PUZZLE } from '@/shared/lib/puzzles';
import { Button, Checkbox, Dialog, toast } from '@/shared/ui';

import { type CsTimerFile, type FileSession, readCsTimerFile } from '../lib/csTimerFile';
import styles from './ImportDialog.module.css';

/** Those that Cubiland knows, as in "2×2×2, 3×3×3 or 4×4×4". */
const CUBES = new Intl.ListFormat(LOCALE, { type: 'disjunction' }).format(PUZZLES.map(puzzleName));

/** The sessions that can be imported. */
const usable = ({ sessions }: CsTimerFile) =>
  sessions.flatMap(({ puzzle, ...session }) => (puzzle ? [{ ...session, puzzle }] : []));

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

  const chosen = file ? usable(file).filter(({ id }) => !left.has(id)) : [];
  const count = chosen.reduce((sum, { solves }) => sum + solves.length, 0);
  const saving = useMutation({
    mutationFn: () => {
      setDone(0);
      return importSessions(queryClient, chosen, setDone);
    },
    onSuccess: (added) => {
      const known = count - added;
      toast.success(
        plural(added, {
          0: 'You already have these solves',
          one: '# solve imported',
          other: '# solves imported',
        }),
        {
          description:
            added > 0 && known > 0
              ? plural(known, {
                  one: 'You already had the other #.',
                  other: 'You already had the other #.',
                })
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

  const isUseless = file !== null && usable(file).length === 0;
  let status;
  if (isUnknown) {
    status = {
      tone: 'error' as const,
      message: t`This is not a file from csTimer. Choose another one.`,
    };
  } else if (isUseless) {
    status = { tone: 'error' as const, message: t`This file has no solves of the ${CUBES}.` };
  } else if (saving.isError) {
    status = {
      tone: 'error' as const,
      message: t`Not all solves could be imported. Try again; none is added twice.`,
    };
  }

  return (
    <Dialog
      open={open}
      onClose={() => {
        // A part that is on its way cannot be taken back.
        if (!saving.isPending) leave();
      }}
      title={t`Import from csTimer`}
      description={
        file && !isUseless
          ? t`Choose the sessions that you want here.`
          : t`In csTimer, open Export and choose “Export to file”. Then choose that file here.`
      }
      status={status}
      actions={
        <>
          {file && !isUseless ? (
            <Button
              loading={saving.isPending}
              loadingLabel={t`Importing`}
              disabled={count === 0}
              onClick={() => saving.mutate()}
            >
              {plural(count, { one: 'Import # solve', other: 'Import # solves' })}
            </Button>
          ) : (
            <Button icon={<FileUp size={18} />} onClick={() => fileRef.current?.click()}>
              <Trans>Choose file</Trans>
            </Button>
          )}
          <Button kind="secondary" disabled={saving.isPending} onClick={leave}>
            <Trans>Cancel</Trans>
          </Button>
        </>
      }
    >
      <input
        ref={fileRef}
        type="file"
        accept=".txt,.json,text/plain,application/json"
        aria-label={t`File from csTimer`}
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
          plural(count, {
            one: `${formatNumber(done)} of # solve`,
            other: `${formatNumber(done)} of # solves`,
          })}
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
  const others = file.sessions.filter(({ puzzle }) => !puzzle);
  const nameAll = (sessions: FileSession[]) => sessions.map(({ name }) => name).join(', ');
  return (
    <>
      <fieldset disabled={disabled} className={styles.sessions}>
        <legend className="visually-hidden">
          <Trans>Sessions to import</Trans>
        </legend>
        {usable(file).map(({ id, name, puzzle, solves }) => (
          <Checkbox
            key={id}
            checked={!left.has(id)}
            onChange={(isChosen) => onChange(id, isChosen)}
            className={styles.session}
          >
            <span className={styles.name}>{name}</span>{' '}
            <span className={styles.count}>
              {puzzle !== USUAL_PUZZLE && `${puzzleName(puzzle)}, `}
              {countOf(solves.length, 'solve')}
            </span>
          </Checkbox>
        ))}
      </fieldset>
      <p className={styles.note}>
        {[
          t`They go into your session with the same name and cube, or into a new one.`,
          others.length > 0 &&
            t`Left out, because they are not for the ${CUBES}: ${ph({ sessions: nameAll(others) })}.`,
          file.undated > 0 &&
            plural(file.undated, {
              one: '# solve has no date in the file, so its date is made up.',
              other: '# solves have no date in the file, so their dates are made up.',
            }),
        ]
          .filter(Boolean)
          .join(' ')}
      </p>
    </>
  );
}
