import { cx } from '@/shared/lib/cx';

import styles from './Switch.module.css';

export interface SwitchProps {
  /** Accessible name. The visible name stands beside the switch. */
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  /** Id of a text that explains what the switch does. */
  describedBy?: string;
  className?: string;
}

/** Turns one thing on or off. */
export function Switch({
  label,
  checked,
  onChange,
  disabled,
  describedBy,
  className,
}: SwitchProps) {
  return (
    <input
      type="checkbox"
      role="switch"
      aria-label={label}
      aria-describedby={describedBy}
      className={cx(styles.switch, className)}
      checked={checked}
      disabled={disabled}
      onChange={(event) => onChange(event.target.checked)}
    />
  );
}
