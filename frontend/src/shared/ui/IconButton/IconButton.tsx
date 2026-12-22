import type { ButtonHTMLAttributes, ReactNode } from 'react';

import { cx } from '@/shared/lib/cx';

import styles from './IconButton.module.css';

export interface IconButtonProps extends Omit<
  ButtonHTMLAttributes<HTMLButtonElement>,
  'aria-label' | 'children'
> {
  /** Accessible name; required because the button shows no text. */
  label: string;
  icon: ReactNode;
  variant?: 'filled' | 'ghost' | 'outline';
  /** Makes the button a toggle and shows its selected state. */
  pressed?: boolean;
}

/** Icon-only button: 44 × 44 px, or 40 × 40 px when outlined. */
export function IconButton({
  label,
  icon,
  variant = 'filled',
  pressed,
  type = 'button',
  className,
  ...rest
}: IconButtonProps) {
  return (
    <button
      {...rest}
      type={type}
      aria-label={label}
      aria-pressed={pressed}
      className={cx(styles.iconButton, styles[variant], className)}
    >
      <span aria-hidden="true" className={styles.icon}>
        {icon}
      </span>
    </button>
  );
}
