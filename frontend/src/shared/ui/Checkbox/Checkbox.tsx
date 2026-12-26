import type { CSSProperties, ReactNode } from 'react';

import { cx } from '@/shared/lib/cx';

import styles from './Checkbox.module.css';

export interface CheckboxProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  /** The visible name, which can be clicked as well. */
  children: ReactNode;
  /** The colour of the box, if it stands for something, such as a line in a chart. */
  color?: string;
  disabled?: boolean;
  className?: string;
}

/** Whether one of several things is included. A setting has a `Switch` instead. */
export function Checkbox({
  checked,
  onChange,
  children,
  color,
  disabled,
  className,
}: CheckboxProps) {
  return (
    <label
      className={cx(styles.checkbox, className)}
      style={color ? ({ '--box': color } as CSSProperties) : undefined}
    >
      <input
        type="checkbox"
        className={styles.box}
        checked={checked}
        disabled={disabled}
        onChange={(event) => onChange(event.target.checked)}
      />
      {children}
    </label>
  );
}
