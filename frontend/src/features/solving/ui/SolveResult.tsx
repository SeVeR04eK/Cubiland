import { type ReactNode, useState } from 'react';

import { cx } from '@/shared/lib/cx';

import type { Penalty, TimedSolve } from '../api/types';
import styles from './Timer.module.css';

const PENALTIES: { value: Penalty; label: string; description: string }[] = [
  { value: 'PLUS_TWO', label: '+2', description: 'Add 2 seconds' },
  { value: 'DNF', label: 'DNF', description: 'Did not finish' },
];

interface SolveResultProps {
  solve: TimedSolve;
  /** The penalty cannot be changed right now. */
  disabled?: boolean;
  onPenalty: (penalty: Penalty) => Promise<void> | void;
  /** Whether the solve was saved. */
  status?: ReactNode;
  /** Buttons after the penalties. */
  actions?: ReactNode;
}

/** What can be done with the solve that just ended. */
export function SolveResult({
  solve,
  disabled = false,
  onPenalty,
  status,
  actions,
}: SolveResultProps) {
  const [changing, setChanging] = useState(false);

  async function toggle(penalty: Penalty) {
    setChanging(true);
    await onPenalty(solve.penalty === penalty ? 'NONE' : penalty);
    setChanging(false);
  }

  return (
    <>
      {status}
      <div className={styles.resultActions}>
        <div role="group" aria-label="Penalty" className={styles.penalties}>
          {PENALTIES.map(({ value, label, description }) => (
            <button
              key={value}
              type="button"
              title={description}
              aria-pressed={solve.penalty === value}
              disabled={disabled || changing}
              className={cx(styles.penalty, solve.penalty === value && styles.penaltySet)}
              onClick={() => void toggle(value)}
            >
              {label}
            </button>
          ))}
        </div>
        {actions}
      </div>
    </>
  );
}
