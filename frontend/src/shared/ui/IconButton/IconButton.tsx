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
  variant?: 'filled' | 'ghost';
  /** Makes the button a toggle and shows its selected state. */
  pressed?: boolean;
}

/** 44 × 44 px icon-only button. */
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
