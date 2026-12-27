import { t } from '@lingui/core/macro';
import type { ButtonHTMLAttributes, MouseEvent, ReactNode } from 'react';

import { cx } from '@/shared/lib/cx';

import styles from './Button.module.css';

/**
 * primary: the one main action of a screen. secondary: steps back, filled on
 * the mat and outlined on the sheet. outline: a third action on the mat.
 * destructive: only for what cannot be brought back.
 */
export type ButtonKind = 'primary' | 'secondary' | 'outline' | 'destructive';
export type ButtonSize = 'large' | 'small';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  kind?: ButtonKind;
  size?: ButtonSize;
  /** Shows what is happening instead of the label, and ignores clicks. */
  loading?: boolean;
  /** What is happening, such as "Saving". */
  loadingLabel?: string;
  /** Icon shown before the label; it is hidden from assistive technology. */
  icon?: ReactNode;
  fullWidth?: boolean;
}

export function Button({
  kind = 'primary',
  size = 'large',
  loading = false,
  loadingLabel = t`Loading`,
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
        styles[size],
        loading && styles.loading,
        fullWidth && styles.fullWidth,
        className,
      )}
      aria-busy={loading || rest['aria-busy']}
      aria-disabled={loading || rest['aria-disabled']}
      onClick={handleClick}
    >
      {/* The label keeps its place while loading, so the button keeps its width. */}
      <span className={styles.label} aria-hidden={loading || undefined}>
        {icon && (
          <span className={styles.icon} aria-hidden="true">
            {icon}
          </span>
        )}
        {children}
      </span>
      {loading && <span className={styles.busyLabel}>{loadingLabel}</span>}
    </button>
  );
}
