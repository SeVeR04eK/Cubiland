import { type ReactNode, useState } from 'react';

import type { Penalty, TimedSolve } from '../api/types';
import { PenaltyButtons } from './PenaltyButtons';
import styles from './Timer.module.css';

interface SolveResultProps {
  solve: TimedSolve;
  /** The penalty cannot be changed right now. */
  disabled?: boolean;
  onPenalty: (penalty: Penalty) => Promise<void> | void;
  /** Below the buttons, so that they stay in place when it goes. */
  status?: ReactNode;
  /** What else can be done, after the penalties. */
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

  async function change(penalty: Penalty) {
    setChanging(true);
    await onPenalty(penalty);
    setChanging(false);
  }

  return (
    <>
      <div className={styles.resultActions}>
        <PenaltyButtons
          penalty={solve.penalty}
          disabled={disabled || changing}
          onChange={(penalty) => void change(penalty)}
        />
        {actions}
      </div>
      {status}
    </>
  );
}
