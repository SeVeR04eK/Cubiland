import type { ReactNode } from 'react';
import { Link, type LinkProps } from 'react-router';

import { cx } from '@/shared/lib/cx';

import type { ButtonKind, ButtonSize } from './Button';
import styles from './Button.module.css';

export interface ButtonLinkProps extends LinkProps {
  kind?: ButtonKind;
  size?: ButtonSize;
  /** Icon shown before the label; it is hidden from assistive technology. */
  icon?: ReactNode;
  fullWidth?: boolean;
}

/** A router link styled as a Button, for actions that navigate. */
export function ButtonLink({
  kind = 'primary',
  size = 'large',
  icon,
  fullWidth = false,
  className,
  children,
  ...rest
}: ButtonLinkProps) {
  return (
    <Link
      {...rest}
      className={cx(
        styles.button,
        styles[kind],
        styles[size],
        fullWidth && styles.fullWidth,
        className,
      )}
    >
      <span className={styles.label}>
        {icon && (
          <span className={styles.icon} aria-hidden="true">
            {icon}
          </span>
        )}
        {children}
      </span>
    </Link>
  );
}
