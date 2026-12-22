import { Check, TriangleAlert } from 'lucide-react';
import { type ComponentPropsWithRef, type ReactNode, useId } from 'react';

import { cx } from '@/shared/lib/cx';

import { Spinner } from '../Spinner/Spinner';
import styles from './TextField.module.css';

export interface TextFieldProps extends Omit<ComponentPropsWithRef<'input'>, 'children'> {
  /** Visible label; always shown, as the design requires. */
  label: string;
  /** Helper text below the control. */
  hint?: string;
  /** Error message; marks the input invalid. Takes precedence over success. */
  error?: string;
  /** Message confirming the value was accepted. */
  success?: string;
  /** Shows a spinner while the value is checked. */
  validating?: boolean;
  validatingLabel?: string;
  /** Control at the end of the input, e.g. a visibility toggle. */
  trailing?: ReactNode;
}

/** Labeled text input with hint, error, success and validating states. */
export function TextField({
  label,
  hint,
  error,
  success,
  validating = false,
  validatingLabel = 'Validating value…',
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

  const status = error ? 'error' : success ? 'success' : validating ? 'validating' : 'idle';
  const message =
    status === 'error'
      ? error
      : status === 'success'
        ? success
        : status === 'validating'
          ? validatingLabel
          : hint;
  // Keep descriptions and invalidity the caller set; add our own on top.
  const describedBy = [ariaDescribedBy, message ? messageId : undefined].filter(Boolean).join(' ');

  return (
    <div className={cx(styles.field, className)}>
      <label className={styles.label} htmlFor={inputId}>
        {label}
      </label>
      <div
        className={cx(
          styles.control,
          status === 'success' && styles.success,
          disabled && styles.disabled,
        )}
      >
        <input
          {...inputProps}
          id={inputId}
          className={styles.input}
          disabled={disabled}
          aria-invalid={status === 'error' ? true : ariaInvalid}
          aria-describedby={describedBy || undefined}
        />
        {status === 'success' && (
          <Check
            aria-hidden="true"
            size={20}
            className={cx(styles.statusIcon, styles.statusIconSuccess)}
          />
        )}
        {status === 'validating' && (
          <Spinner className={cx(styles.statusIcon, styles.statusIconValidating)} />
        )}
        {trailing}
      </div>
      {/* Stays mounted so validation results that arrive after focus has
          left the field are still announced. */}
      <div aria-live="polite" className={styles.messageRegion}>
        {message && (
          <p
            id={messageId}
            className={cx(
              styles.message,
              status === 'error' && styles.messageError,
              status === 'success' && styles.messageSuccess,
            )}
          >
            {status === 'error' && (
              <TriangleAlert aria-hidden="true" size={19} className={styles.messageIcon} />
            )}
            {message}
          </p>
        )}
      </div>
    </div>
  );
}
