import { formatNumber } from '@/shared/i18n';
import { ph, t } from '@lingui/core/macro';
import { Trans } from '@lingui/react/macro';
import { type FormEvent, useId, useRef, useState } from 'react';

import { type Solve, useSolveNotes } from '@/features/solving';
import type { Puzzle } from '@/shared/lib/puzzles';
import { Button, Dialog, TextArea } from '@/shared/ui';

import { isUnsolved, readSolution, solves } from '../lib/reconstruction';
import { turnsOf } from '../lib/solutionTexts';
import styles from './NotesDialog.module.css';

/** What the API accepts. */
const MAX_NOTE = 1_000;
const MAX_SOLUTION = 2_000;

interface NotesDialogProps {
  solve: Solve;
  /** Unknown until its session is loaded. */
  puzzle: Puzzle | undefined;
  open: boolean;
  onClose: () => void;
}

/** Where the user writes a note and the moves of the solution. */
export function NotesDialog({ solve, puzzle, open, onClose }: NotesDialogProps) {
  const formId = useId();
  const solutionRef = useRef<HTMLTextAreaElement>(null);
  const save = useSolveNotes();
  // They stay when the dialog is closed by accident. Only "Cancel" drops them.
  const [draft, setDraft] = useState<{ note: string; solution: string }>();
  const [error, setError] = useState<string>();
  const note = draft?.note ?? solve.note ?? '';
  const solution = draft?.solution ?? solve.reconstruction ?? '';

  function change(changes: Partial<{ note: string; solution: string }>) {
    setDraft({ note, solution, ...changes });
  }

  function close() {
    // A request cannot be taken back once it is sent.
    if (save.isPending) return;
    save.reset();
    onClose();
  }

  function drop() {
    setDraft(undefined);
    setError(undefined);
    close();
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (save.isPending) return;
    const notes = { note: note.trim() || null, reconstruction: solution.trim() || null };
    const isNewSolution = notes.reconstruction !== solve.reconstruction;
    if (notes.note === solve.note && !isNewSolution) return drop();
    const read = readSolution(solution);
    // One that is already saved must not keep the note from being changed.
    if (isNewSolution && 'wrongMove' in read) {
      setError(t`“${read.wrongMove}” in line ${read.line} is not a move.`);
      solutionRef.current?.focus();
      return;
    }
    save.mutate(
      { solve, notes },
      {
        onSuccess: () => {
          setDraft(undefined);
          onClose();
        },
      },
    );
  }

  return (
    <Dialog
      open={open}
      onClose={close}
      title={t`Notes on this solve`}
      status={
        save.isError
          ? { tone: 'error', message: t`The notes could not be saved. Try again.` }
          : undefined
      }
      actions={
        <>
          <Button type="submit" form={formId} loading={save.isPending} loadingLabel={t`Saving`}>
            <Trans>Save notes</Trans>
          </Button>
          <Button kind="secondary" disabled={save.isPending} onClick={drop}>
            <Trans>Cancel</Trans>
          </Button>
        </>
      }
      className={styles.dialog}
    >
      <form id={formId} noValidate className={styles.form} onSubmit={submit}>
        <TextArea
          data-autofocus
          label={t`Note`}
          name="note"
          rows={3}
          count={t`${ph({ length: formatNumber(note.length) })} of ${ph({ most: formatNumber(MAX_NOTE) })}`}
          maxLength={MAX_NOTE}
          value={note}
          readOnly={save.isPending}
          onChange={(event) => change({ note: event.target.value })}
        />
        <TextArea
          ref={solutionRef}
          label={t`Solution`}
          name="solution"
          rows={6}
          placeholder={`x2 // inspection
D' R2 F R // cross`}
          hint={aboutSolution(solution, solve, puzzle)}
          error={error}
          maxLength={MAX_SOLUTION}
          autoCapitalize="off"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          value={solution}
          readOnly={save.isPending}
          onChange={(event) => {
            change({ solution: event.target.value });
            setError(undefined);
          }}
        />
      </form>
    </Dialog>
  );
}

/** While the user is writing, so that a slip shows where it happens. */
function aboutSolution(
  text: string,
  { scramble, duration_ms }: Solve,
  puzzle: Puzzle | undefined,
): string {
  const solution = readSolution(text);
  if ('wrongMove' in solution || solution.turnCount === 0)
    return t`One step in each line. Its name can stand behind two slashes.`;
  const turns = turnsOf(solution.turnCount, duration_ms);
  if (!scramble || !puzzle) return turns;
  if (solves(solution, scramble, puzzle)) return `${turns} ${t`The cube is solved.`}`;
  return isUnsolved(solution, scramble, puzzle)
    ? `${turns} ${t`The cube is not solved yet.`}`
    : turns;
}
