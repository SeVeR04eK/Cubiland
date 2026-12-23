import { cx } from '@/shared/lib/cx';

import styles from './Switch.module.css';

export interface SwitchProps {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  className?: string;
}

/** Turns one thing on or off. */
export function Switch({ label, checked, onChange, disabled, className }: SwitchProps) {
  return (
    <label className={cx(styles.switch, className)}>
      <input
        type="checkbox"
        role="switch"
        className={styles.track}
        checked={checked}
        disabled={disabled}
        onChange={(event) => onChange(event.target.checked)}
      />
      {label}
    </label>
  );
}
