import { TriangleAlert } from 'lucide-react';
import { type ComponentPropsWithRef, type ReactNode, useId } from 'react';

import { cx } from '@/shared/lib/cx';

import styles from './TextField.module.css';

export interface TextFieldProps extends Omit<ComponentPropsWithRef<'input'>, 'children'> {
  /** Visible label; always shown, as the design requires. */
  label: string;
  /** Helper text below the control. */
  hint?: string;
  /** Error message; marks the input invalid and takes the place of the hint. */
  error?: string;
  /** Link at the end of the label's row, e.g. "Forgot password?". */
  link?: ReactNode;
  /** Control at the end of the input, e.g. a visibility toggle. */
  trailing?: ReactNode;
}

/** Labeled text input with a hint or an error below it. */
export function TextField({
  label,
  hint,
  error,
  link,
  trailing,
  id,
  className,
  disabled,
  'aria-invalid': ariaInvalid,
  'aria-describedby': ariaDescribedBy,
  ...inputProps
}: TextFieldProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const messageId = `${inputId}-message`;

  const message = error ?? hint;
  // Keep descriptions and invalidity the caller set; add our own on top.
  const describedBy = [ariaDescribedBy, message ? messageId : undefined].filter(Boolean).join(' ');

  return (
    <div className={cx(styles.field, className)}>
      <div className={styles.labelRow}>
        <label className={styles.label} htmlFor={inputId}>
          {label}
        </label>
        {link}
      </div>
      <div className={cx(styles.control, disabled && styles.disabled)}>
        <input
          {...inputProps}
          id={inputId}
          className={styles.input}
          disabled={disabled}
          aria-invalid={error ? true : ariaInvalid}
          aria-describedby={describedBy || undefined}
        />
        {trailing}
      </div>
      {/* Stays mounted so validation results that arrive after focus has
          left the field are still announced. */}
      <div aria-live="polite" className={styles.messageRegion}>
        {message && (
          // The key lets an error that replaces the hint fade in.
          <p
            key={error ? 'error' : 'hint'}
            id={messageId}
            className={cx(styles.message, error && styles.messageError)}
          >
            {error && <TriangleAlert aria-hidden="true" size={18} className={styles.messageIcon} />}
            {message}
          </p>
        )}
      </div>
    </div>
  );
}
