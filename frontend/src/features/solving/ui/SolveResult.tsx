import { Trash2, WifiOff } from 'lucide-react';
import { useState } from 'react';

import { useTimeDecimals } from '@/features/settings';
import { ShareButton } from '@/features/sharing';
import { cx } from '@/shared/lib/cx';
import { formatFullDay } from '@/shared/lib/formatDate';
import { type Puzzle, titleFor } from '@/shared/lib/puzzles';
import { Button } from '@/shared/ui';

import type { Penalty, TimedSolve } from '../api/types';
import { formatResult } from '../lib/formatTime';
import type { Remark } from '../lib/remark';
import { useTimeEntry } from '../model/timeEntry';
import { NextHint } from './Hints';
import { PenaltyButtons } from './PenaltyButtons';
import styles from './SolveResult.module.css';

interface SolveResultProps {
  solve: TimedSolve;
  puzzle: Puzzle;
  /** What is new about it. */
  remark: Remark | undefined;
  inspects: boolean;
  onPenalty: (penalty: Penalty) => void;
  onDelete: () => Promise<void> | void;
}

/** What there is to say about the solve that just ended, and to correct in it. */
export function SolveResult({
  solve,
  puzzle,
  remark,
  inspects,
  onPenalty,
  onDelete,
}: SolveResultProps) {
  const isTyping = useTimeEntry((state) => state.isTyped);
  const decimals = useTimeDecimals();
  const [deleting, setDeleting] = useState(false);

  async function remove() {
    setDeleting(true);
    await onDelete();
    setDeleting(false);
  }

  return (
    <>
      <p className={cx(styles.remark, remark?.kind === 'plain' && styles.plain)}>
        {remark?.text}
        {remark?.detail && <span className={styles.detail}> {remark.detail}</span>}
      </p>
      <div className={styles.actions}>
        {/* A changed solve is saved again, which would bring a deleted one back. */}
        <PenaltyButtons penalty={solve.penalty} disabled={deleting} onChange={onPenalty} />
        <Button
          kind="secondary"
          size="small"
          icon={<Trash2 size={18} />}
          loading={deleting}
          loadingLabel="Deleting"
          onClick={() => void remove()}
        >
          Delete
        </Button>
        {remark?.kind === 'record' && (
          <ShareButton
            result={{
              title: titleFor(puzzle, 'Personal best'),
              puzzle,
              isRecord: true,
              time: formatResult(solve, decimals),
              scramble: solve.scramble,
              date: formatFullDay(solve.solved_at),
            }}
          />
        )}
      </div>
      <p className={styles.hint}>
        {isTyping ? (
          'Type the time of the next solve.'
        ) : (
          <NextHint inspects={inspects} puzzle={puzzle} />
        )}
      </p>
    </>
  );
}

interface UnsavedResultProps {
  saving: boolean;
  onSave: () => void;
  onThrowAway: () => void;
}

/** The solve that just ended could not be saved. */
export function UnsavedResult({ saving, onSave, onThrowAway }: UnsavedResultProps) {
  return (
    <div className={styles.unsaved}>
      <div role="alert">
        <p className={styles.failure}>
          <WifiOff aria-hidden="true" size={24} />
          This solve is not saved yet.
        </p>
        <p className={styles.explanation}>
          The server could not be reached. Keep this page open and your time stays here.
        </p>
      </div>
      <div className={styles.actions}>
        <Button size="small" loading={saving} loadingLabel="Saving" onClick={onSave}>
          Save again
        </Button>
        <Button
          kind="secondary"
          size="small"
          icon={<Trash2 size={18} />}
          disabled={saving}
          onClick={onThrowAway}
        >
          Throw away
        </Button>
      </div>
    </div>
  );
}

interface OptionalResultProps {
  solve: TimedSolve;
  onPenalty: (penalty: Penalty) => void;
  onSave: () => void;
}

/** For users who save only the solves they choose. */
export function OptionalResult({ solve, onPenalty, onSave }: OptionalResultProps) {
  return (
    <>
      <p role="status" className={styles.remark}>
        This solve is not saved.
        <span className={styles.detail}> The next one takes its place.</span>
      </p>
      <div className={styles.actions}>
        <Button size="small" onClick={onSave}>
          Save solve
        </Button>
        <PenaltyButtons penalty={solve.penalty} onChange={onPenalty} />
      </div>
    </>
  );
}
