import type { ButtonHTMLAttributes, MouseEvent, ReactNode } from 'react';

import { cx } from '@/shared/lib/cx';

import { Spinner } from '../Spinner/Spinner';
import styles from './Button.module.css';

export type ButtonKind = 'primary' | 'secondary' | 'outline' | 'achievement' | 'destructive';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  /** Visual style. Achievement (yellow) is reserved for rewards. */
  kind?: ButtonKind;
  /** Shows a spinner and busy text, and ignores clicks. */
  loading?: boolean;
  /** Text shown while loading. */
  loadingLabel?: string;
  /** Icon shown before the label; it is hidden from assistive technology. */
  icon?: ReactNode;
  fullWidth?: boolean;
}

export function Button({
  kind = 'primary',
  loading = false,
  loadingLabel = 'Loading…',
  icon,
  fullWidth = false,
  type = 'button',
  className,
  children,
  onClick,
  ...rest
}: ButtonProps) {
  function handleClick(event: MouseEvent<HTMLButtonElement>) {
    // Loading uses aria-disabled rather than disabled so the button keeps
    // focus; preventDefault also stops a submit button submitting twice.
    if (loading) {
      event.preventDefault();
      return;
    }
    onClick?.(event);
  }

  return (
    <button
      {...rest}
      type={type}
      className={cx(
        styles.button,
        styles[kind],
        loading && styles.loading,
        fullWidth && styles.fullWidth,
        className,
      )}
      aria-busy={loading || rest['aria-busy']}
      aria-disabled={loading || rest['aria-disabled']}
      onClick={handleClick}
    >
      {loading ? (
        <Spinner />
      ) : (
        icon && (
          <span className={styles.icon} aria-hidden="true">
            {icon}
          </span>
        )
      )}
      {loading ? loadingLabel : children}
    </button>
  );
}
