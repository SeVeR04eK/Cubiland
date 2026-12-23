import { cx } from '@/shared/lib/cx';

import type { Penalty } from '../api/types';
import styles from './Timer.module.css';

const PENALTIES: { value: Penalty; label: string; description: string }[] = [
  { value: 'PLUS_TWO', label: '+2', description: 'Add 2 seconds' },
  { value: 'DNF', label: 'DNF', description: 'Did not finish' },
];

interface PenaltyButtonsProps {
  penalty: Penalty;
  disabled?: boolean;
  onChange: (penalty: Penalty) => void;
}

/** Sets a penalty; pressing the one that is set takes it back. */
export function PenaltyButtons({ penalty, disabled, onChange }: PenaltyButtonsProps) {
  return (
    <div role="group" aria-label="Penalty" className={styles.penalties}>
      {PENALTIES.map(({ value, label, description }) => (
        <button
          key={value}
          type="button"
          title={description}
          aria-pressed={penalty === value}
          disabled={disabled}
          className={cx(styles.penalty, penalty === value && styles.penaltySet)}
          onClick={() => onChange(penalty === value ? 'NONE' : value)}
        >
          {label}
        </button>
      ))}
    </div>
  );
}
