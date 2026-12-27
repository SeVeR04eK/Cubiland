import { t } from '@lingui/core/macro';

import { cx } from '@/shared/lib/cx';
import { Button } from '@/shared/ui';

import type { Penalty } from '../api/types';
import styles from './PenaltyButtons.module.css';

const PENALTIES: { value: Penalty; label: string; description: string }[] = [
  { value: 'PLUS_TWO', label: '+2', description: t`Add 2 seconds` },
  { value: 'DNF', label: 'DNF', description: t`Did not finish` },
];

interface PenaltyButtonsProps {
  penalty: Penalty;
  disabled?: boolean;
  onChange: (penalty: Penalty) => void;
}

/** Sets a penalty; pressing the one that is set takes it back. */
export function PenaltyButtons({ penalty, disabled, onChange }: PenaltyButtonsProps) {
  return (
    <div role="group" aria-label={t`Penalty`} className={styles.penalties}>
      {PENALTIES.map(({ value, label, description }) => (
        <Button
          key={value}
          kind="secondary"
          size="small"
          title={description}
          aria-pressed={penalty === value}
          disabled={disabled}
          className={cx(styles.penalty, penalty === value && styles.set)}
          onClick={() => onChange(penalty === value ? 'NONE' : value)}
        >
          {label}
        </Button>
      ))}
    </div>
  );
}
