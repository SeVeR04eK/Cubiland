import { TriangleAlert } from 'lucide-react';
import { type ComponentPropsWithRef, useId } from 'react';

import { cx } from '@/shared/lib/cx';

import styles from '../TextField/TextField.module.css';

export interface TextAreaProps extends Omit<ComponentPropsWithRef<'textarea'>, 'children'> {
  /** Visible label; always shown, as the design requires. */
  label: string;
  /** Helper text below the control. */
  hint?: string;
  /** Error message; marks the text invalid and replaces the hint. */
  error?: string;
}

/** Labeled multi-line text input, styled as TextField. */
export function TextArea({
  label,
  hint,
  error,
  id,
  className,
  'aria-invalid': ariaInvalid,
  'aria-describedby': ariaDescribedBy,
  ...textareaProps
}: TextAreaProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const messageId = `${inputId}-message`;
  const message = error ?? hint;
  // Keep descriptions and invalidity the caller set; add our own on top.
  const describedBy = [ariaDescribedBy, message ? messageId : undefined].filter(Boolean).join(' ');

  return (
    <div className={cx(styles.field, className)}>
      <label className={styles.label} htmlFor={inputId}>
        {label}
      </label>
      <div className={styles.control}>
        <textarea
          {...textareaProps}
          id={inputId}
          className={cx(styles.input, styles.multiline)}
          aria-invalid={error ? true : ariaInvalid}
          aria-describedby={describedBy || undefined}
        />
      </div>
      <div aria-live="polite" className={styles.messageRegion}>
        {message && (
          <p id={messageId} className={cx(styles.message, error && styles.messageError)}>
            {error && <TriangleAlert aria-hidden="true" size={19} className={styles.messageIcon} />}
            {message}
          </p>
        )}
      </div>
    </div>
  );
}
