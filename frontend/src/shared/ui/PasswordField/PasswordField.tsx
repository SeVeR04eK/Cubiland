import { useState } from 'react';

import { TextField, type TextFieldProps } from '../TextField/TextField';
import styles from './PasswordField.module.css';

export type PasswordFieldProps = Omit<TextFieldProps, 'type' | 'trailing'>;

/** The design's own eye icon: struck through while the password is shown. */
function VisibilityIcon({ visible }: { visible: boolean }) {
  return (
    <svg
      aria-hidden="true"
      width={18}
      height={18}
      viewBox="9 9 18 18"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.275}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M10.5 18S13.125 13.5 18 13.5 25.5 18 25.5 18 22.875 22.5 18 22.5 10.5 18 10.5 18Z" />
      <circle cx={18} cy={18} r={1.95} />
      {visible && (
        <>
          {/* Wider stroke in the input's colour, so the slash cuts the eye. */}
          <path d="M11.25 11.25 24.75 24.75" className={styles.slashGap} />
          <path d="M11.25 11.25 24.75 24.75" />
        </>
      )}
    </svg>
  );
}

/** TextField for passwords, with a button that shows or hides the value. */
export function PasswordField({ label, disabled, ...rest }: PasswordFieldProps) {
  const [visible, setVisible] = useState(false);

  return (
    <TextField
      {...rest}
      label={label}
      disabled={disabled}
      type={visible ? 'text' : 'password'}
      // Shown as text, a password must still not be corrected or capitalized.
      autoCapitalize="none"
      autoCorrect="off"
      spellCheck={false}
      trailing={
        <button
          type="button"
          className={styles.toggle}
          aria-label={`${visible ? 'Hide' : 'Show'} ${label.toLowerCase()}`}
          disabled={disabled}
          onClick={() => setVisible((value) => !value)}
        >
          <VisibilityIcon visible={visible} />
        </button>
      }
    />
  );
}
